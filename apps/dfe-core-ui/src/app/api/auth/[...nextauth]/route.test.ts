/** @vitest-environment node */

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { nextAuthHandler, getToken, endEngineSessions, warn } = vi.hoisted(
  () => ({
    warn: vi.fn(),
    nextAuthHandler: vi.fn(),
    getToken: vi.fn(),
    endEngineSessions: vi.fn(),
  }),
);

vi.mock('next-auth', () => ({ default: () => nextAuthHandler }));
vi.mock('next-auth/jwt', () => ({ getToken }));
vi.mock('@/core/server/logger', () => ({ createLogger: () => ({ warn }) }));
vi.mock('@/core/auth/endEngineSessions', () => ({ endEngineSessions }));
vi.mock('@/core/config/auth', () => ({
  authOptions: {},
  engineBaseUrl: 'http://engine.test',
}));

const { GET, POST } = await import('./route');

const SESSION_CLEARED =
  '__Secure-next-auth.session-token=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax';

const call = (action: string, origin = 'https://dfe.example.com') =>
  [
    new NextRequest(`${origin}/api/auth/${action}`, { method: 'POST' }),
    { params: Promise.resolve({ nextauth: [action] }) },
  ] as const;

// What NextAuth answers: a passed sign-out clears its session cookie, a refused one does not.
const nextAuthAnswers = (setCookies: string[]) =>
  nextAuthHandler.mockImplementation(async () => {
    const response = new Response(JSON.stringify({ url: '/login' }), {
      headers: { 'Content-Type': 'application/json' },
    });
    for (const cookie of setCookies) {
      response.headers.append('Set-Cookie', cookie);
    }
    return response;
  });

const dfeTokenCookies = (response: Response) =>
  response.headers
    .getSetCookie()
    .filter((cookie) => cookie.startsWith('dfe_token='));

describe('NextAuth route', () => {
  beforeEach(() => {
    nextAuthAnswers([SESSION_CLEARED]);
    getToken.mockResolvedValue({ accessToken: 'engine-jwt' });
    endEngineSessions.mockResolvedValue(true);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  test('sign-out ends the engine sessions with the token the session held', async () => {
    await POST(...call('signout'));

    expect(endEngineSessions).toHaveBeenCalledWith(
      'engine-jwt',
      'http://engine.test',
    );
  });

  test('a sign-out NextAuth refused (no session cleared) leaves the engine sessions alone', async () => {
    nextAuthAnswers([]);

    await POST(...call('signout'));

    expect(endEngineSessions).not.toHaveBeenCalled();
  });

  test('an engine that cannot end the sessions does not stop the local sign-out', async () => {
    endEngineSessions.mockResolvedValue(false);

    const response = await POST(...call('signout'));

    expect(response.headers.getSetCookie()).toContain(SESSION_CLEARED);
    expect(dfeTokenCookies(response)).toHaveLength(1);
  });

  test.each([
    ['ended', true, 0],
    ['did not end', false, 1],
  ])(
    'sessions the engine %s are logged without the token',
    async (_, ended, warnings) => {
      endEngineSessions.mockResolvedValue(ended);

      await POST(...call('signout'));

      expect(warn).toHaveBeenCalledTimes(warnings);
      expect(JSON.stringify(warn.mock.calls)).not.toContain('engine-jwt');
    },
  );

  test('a browser with no session asks the engine nothing', async () => {
    getToken.mockResolvedValue(null);

    await POST(...call('signout'));

    expect(endEngineSessions).not.toHaveBeenCalled();
  });

  test('sign-out expires the Domain-scoped dfe_token the proxy planted, and the host-only one', async () => {
    vi.stubEnv('DFE_COOKIE_DOMAIN', 'example.com');

    const response = await POST(...call('signout'));

    const cleared = dfeTokenCookies(response);
    expect(cleared).toEqual([
      expect.stringMatching(
        /^dfe_token=; Domain=example\.com; Path=\/; Max-Age=0;.*; HttpOnly; SameSite=Lax; Secure$/,
      ),
      expect.stringMatching(
        /^dfe_token=; Path=\/; Max-Age=0;.*; HttpOnly; SameSite=Lax; Secure$/,
      ),
    ]);
    // NextAuth's own session cookie still goes out alongside.
    expect(response.headers.getSetCookie()).toContain(SESSION_CLEARED);
  });

  test('with no cookie domain only the host-only cookie exists to expire', async () => {
    const response = await POST(...call('signout'));

    expect(dfeTokenCookies(response)).toEqual([
      expect.stringMatching(/^dfe_token=; Path=\/; Max-Age=0;/),
    ]);
  });

  test('over plain http the expiry is not marked Secure, matching how it was planted', async () => {
    const response = await POST(...call('signout', 'http://localhost:3000'));

    expect(dfeTokenCookies(response)[0]).not.toContain('Secure');
  });

  test('other NextAuth posts leave the engine and dfe_token alone', async () => {
    for (const action of ['session', 'callback', '_log']) {
      const response = await POST(...call(action));

      expect(dfeTokenCookies(response)).toEqual([]);
    }
    expect(getToken).not.toHaveBeenCalled();
    expect(endEngineSessions).not.toHaveBeenCalled();
  });

  describe('session renewal', () => {
    const RENEWED_SESSION =
      '__Secure-next-auth.session-token=renewed-session; Path=/; HttpOnly; Secure; SameSite=Lax';
    const expiresAt = Date.now() + 3_600_000;

    beforeEach(() => {
      nextAuthAnswers([RENEWED_SESSION]);
      getToken.mockResolvedValue({
        accessToken: 'renewed-jwt',
        accessTokenExpiresAt: expiresAt,
      });
    });

    test('plants the renewed engine token the session now holds', async () => {
      vi.stubEnv('DFE_COOKIE_DOMAIN', 'example.com');

      const response = await POST(...call('session'));

      const [planted] = dfeTokenCookies(response);
      expect(planted).toMatch(/^dfe_token=renewed-jwt;/);
      expect(planted).toMatch(/Max-Age=3[56]\d\d/);
      expect(planted).toContain('Domain=example.com');
      expect(planted).toContain('Path=/');
      expect(planted).toContain('HttpOnly');
      expect(planted).toContain('Secure');
      expect(planted).toMatch(/SameSite=lax/i);
      const { req } = getToken.mock.calls[0][0];
      expect(req.headers.get('cookie')).toBe(
        '__Secure-next-auth.session-token=renewed-session',
      );
    });

    test.each([
      [
        'an expired session',
        { accessToken: 'old', error: 'AccessTokenExpired' },
      ],
      [
        'an account that must change its password',
        { accessToken: 'new', passwordChangeRequired: true },
      ],
      ['no access token', { roles: [] }],
      ['no session at all', null],
    ])('plants nothing for %s', async (_label, token) => {
      getToken.mockResolvedValue(token);

      const response = await POST(...call('session'));

      expect(dfeTokenCookies(response)).toEqual([]);
    });

    test('plants nothing when NextAuth set no session cookie', async () => {
      nextAuthAnswers([]);

      const response = await POST(...call('session'));

      expect(dfeTokenCookies(response)).toEqual([]);
      expect(getToken).not.toHaveBeenCalled();
    });
  });

  test('GET is NextAuth untouched', () => {
    expect(GET).toBe(nextAuthHandler);
  });
});
