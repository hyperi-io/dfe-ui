/** @vitest-environment node */

import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { TFetchSetupStatusResponse } from '@/core/hooks/useFetchSetupStatus/types';
import { SETUP_COMPLETE_TTL_MS } from '@/core/config/engineTimeout';
import { expiredEngineTokenCookies } from '@/core/config/engineTokenCookie';

const { authMiddleware, getSetupStatus, getToken } = vi.hoisted(() => ({
  authMiddleware: vi.fn(),
  getSetupStatus: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock('next-auth/middleware', () => ({
  withAuth: () => authMiddleware,
}));

vi.mock('next-auth/jwt', () => ({
  getToken,
}));

vi.mock('@/core/server/actions/getSetupStatus', async () => ({
  ...(await vi.importActual<
    typeof import('@/core/server/actions/getSetupStatus')
  >('@/core/server/actions/getSetupStatus')),
  getSetupStatus,
}));

const { default: proxy, config } = await import('./proxy');
const { EngineUnreachableError } =
  await import('@/core/server/actions/getSetupStatus');
const { forgetSetupComplete } =
  await import('@/core/server/actions/isSetupComplete');

const setupStatus = (complete: boolean): TFetchSetupStatusResponse => ({
  initial_setup: {
    complete,
    current_step: null,
    steps: [],
    pending_steps: [],
    completed_steps: [],
    step_details: [],
  },
  oidc_providers: [],
  organisations: [],
  default_credentials: false,
  deploy_kind: 'local',
  credential_fetch_command: '',
  default_engine: 'MergeTree',
  default_ttl_days: 90,
  admin_username: 'admin',
  admin_retired: false,
  retire_admin_available: false,
});

const request = (
  path: string,
  cookie?: string,
  headers: Record<string, string> = {},
) =>
  new NextRequest(`http://localhost${path}`, {
    headers: cookie ? { ...headers, cookie } : headers,
  });

const policyOf = (response: Response) =>
  response.headers.get('content-security-policy');

// NextResponse.next carries the rewritten request headers under this prefix.
const forwardedPolicyOf = (response: Response) =>
  response.headers.get('x-middleware-request-content-security-policy');

const nonceOf = (policy: string | null) =>
  policy?.match(/'nonce-([^']+)'/)?.[1];

describe('proxy (auth middleware)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    forgetSetupComplete();
    getToken.mockResolvedValue(null);
    getSetupStatus.mockResolvedValue(setupStatus(true));
    authMiddleware.mockResolvedValue(
      NextResponse.redirect(new URL('http://localhost/login')),
    );
  });

  test('sends an unauthenticated request to /login, not the wizard, while initial setup is incomplete', async () => {
    // The wizard's every call is an authenticated engine call, so handing it to
    // an anonymous visitor produces a form that 401s on submit (dfe-ui#206).
    getSetupStatus.mockResolvedValue(setupStatus(false));

    const response = await proxy(request('/sources'), undefined as never);

    expect(response.headers.get('location')).toBe('http://localhost/login');
    // The ordering, not just the destination: an anonymous request must cost no
    // engine round trip.
    expect(getSetupStatus).not.toHaveBeenCalled();
  });

  test('redirects an authenticated request to /setup while initial setup is incomplete', async () => {
    getSetupStatus.mockResolvedValue(setupStatus(false));
    authMiddleware.mockResolvedValue(NextResponse.next());

    const response = await proxy(request('/'), undefined as never);

    expect(response.headers.get('location')).toBe('http://localhost/setup');
  });

  test('a leftover dfe_token without a session is not a sign-in', async () => {
    const response = await proxy(
      request('/sources', 'dfe_token=engine-jwt'),
      undefined as never,
    );

    expect(authMiddleware).toHaveBeenCalled();
    expect(response.headers.get('location')).toBe('http://localhost/login');
  });

  test('lets the page through when the engine URL is not configured', async () => {
    getSetupStatus.mockRejectedValue(
      new Error('Neither INTERNAL_API_URL nor NEXT_PUBLIC_API_URL is set'),
    );
    authMiddleware.mockResolvedValue(NextResponse.next());

    const response = await proxy(request('/sources'), undefined as never);

    expect(response.headers.get('location')).toBeNull();
  });

  test('defers to withAuth when initial setup is complete', async () => {
    await proxy(request('/sources'), undefined as never);

    expect(authMiddleware).toHaveBeenCalled();
  });

  test('sends a session on an issued password to the change screen, ahead of the wizard', async () => {
    getSetupStatus.mockResolvedValue(setupStatus(false));
    authMiddleware.mockResolvedValue(NextResponse.next());
    getToken.mockResolvedValue({
      accessToken: 'engine-jwt',
      passwordChangeRequired: true,
    });

    const response = await proxy(request('/sources'), undefined as never);

    expect(response.headers.get('location')).toBe(
      'http://localhost/change-password',
    );
    // The embedded data plane gets no token for an account that may use nothing yet.
    expect(response.cookies.get('dfe_token')).toBeUndefined();
  });

  test('lets a session that has changed its password through', async () => {
    authMiddleware.mockResolvedValue(NextResponse.next());
    getToken.mockResolvedValue({
      accessToken: 'engine-jwt',
      passwordChangeRequired: false,
    });

    const response = await proxy(request('/sources'), undefined as never);

    expect(response.headers.get('location')).toBeNull();
    expect(response.cookies.get('dfe_token')?.value).toBe('engine-jwt');
  });

  test('plants dfe_token on the Domain and Path sign-out expires it with', async () => {
    vi.stubEnv('DFE_COOKIE_DOMAIN', 'example.com');
    authMiddleware.mockResolvedValue(NextResponse.next());
    getToken.mockResolvedValue({
      accessToken: 'engine-jwt',
      passwordChangeRequired: false,
    });

    const response = await proxy(request('/sources'), undefined as never);

    expect(response.cookies.get('dfe_token')).toMatchObject({
      domain: 'example.com',
      path: '/',
    });
    expect(expiredEngineTokenCookies(false)[0]).toMatch(
      /^dfe_token=; Domain=example\.com; Path=\/;/,
    );
  });

  test('plants no dfe_token for a session whose token was refused', async () => {
    getToken.mockResolvedValue({
      accessToken: 'revoked',
      error: 'AccessTokenExpired',
    });

    const response = await proxy(request('/sources'), undefined as never);

    expect(response.cookies.get('dfe_token')).toBeUndefined();
  });
});

describe('proxy matcher', () => {
  const guards = (url: string) =>
    unstable_doesMiddlewareMatch({ config, url: `http://localhost${url}` });

  // An anonymous browser, an email client or an uptime check fetches these with no session.
  test.each(['/brand/dfe-logo-dark.svg', '/brand/dfe-logo-light.svg'])(
    '%s is served without the auth guard',
    (path) => {
      expect(guards(path)).toBe(false);
    },
  );

  test.each(['/', '/login', '/sources', '/brand', '/brandy', '/brand-new'])(
    '%s still goes through the proxy',
    (path) => {
      expect(guards(path)).toBe(true);
    },
  );

  test.each([
    '/livez',
    '/readyz',
    '/metrics',
    '/favicon.ico',
    '/_next/static/chunks/app.js',
    '/api/auth/session',
  ])('%s stays outside the proxy', (path) => {
    expect(guards(path)).toBe(false);
  });
});

describe('proxy (content security policy)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    forgetSetupComplete();
    getToken.mockResolvedValue({
      accessToken: 'engine-jwt',
      passwordChangeRequired: false,
    });
    getSetupStatus.mockResolvedValue(setupStatus(true));
    authMiddleware.mockResolvedValue(NextResponse.next());
  });

  test.each(['/login', '/login/oidc', '/setup/welcome', '/change-password'])(
    '%s gets the policy without an auth check',
    async (path) => {
      const response = await proxy(request(path), undefined as never);

      expect(authMiddleware).not.toHaveBeenCalled();
      expect(response.headers.get('location')).toBeNull();
      expect(policyOf(response)).toMatch(
        /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
      );
    },
  );

  test('the page and the renderer see the same nonce, so Next can stamp its scripts', async () => {
    const response = await proxy(request('/sources'), undefined as never);

    const policy = policyOf(response);
    expect(nonceOf(policy)).toBeTruthy();
    expect(forwardedPolicyOf(response)).toBe(policy);
    // The login callback path still reaches the (auth) layout alongside it.
    expect(
      response.headers.get('x-middleware-request-x-dfe-callback-path'),
    ).toBe('/sources');
  });

  test('every response gets its own nonce', async () => {
    const first = await proxy(request('/sources'), undefined as never);
    const second = await proxy(request('/sources'), undefined as never);

    expect(nonceOf(policyOf(first))).not.toBe(nonceOf(policyOf(second)));
  });

  test('the HyperDX embed on another port is framed from the host the browser used', async () => {
    vi.stubEnv('HYPERDX_PORT', '8091');

    const response = await proxy(
      request('/observe', undefined, { 'x-forwarded-host': 'dfe.lan:3000' }),
      undefined as never,
    );

    expect(policyOf(response)).toContain('frame-src dfe.lan:8091');
  });

  test('an own-hostname HyperDX is framed by its origin', async () => {
    vi.stubEnv('HYPERDX_URL', 'https://hyperdx.example.com');

    const response = await proxy(request('/observe'), undefined as never);

    expect(policyOf(response)).toContain(
      'frame-src https://hyperdx.example.com',
    );
  });
});

describe('how often the setup status is asked for', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    forgetSetupComplete();
    getToken.mockResolvedValue({
      accessToken: 'engine-jwt',
      passwordChangeRequired: false,
    });
    getSetupStatus.mockResolvedValue(setupStatus(true));
    authMiddleware.mockImplementation(() => NextResponse.next());
  });

  const visit = () => proxy(request('/sources'), undefined as never);

  const locationsOf = async (visits: number) => {
    const locations = [];
    for (let turn = 0; turn < visits; turn += 1) {
      locations.push((await visit()).headers.get('location'));
    }
    return locations;
  };

  const TO_SETUP = 'http://localhost/setup';

  test('requests that arrive together share one call', async () => {
    let answer = () => {};
    getSetupStatus.mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve(setupStatus(false));
      }),
    );
    const visits = Promise.all([visit(), visit(), visit()]);
    await vi.waitFor(() => expect(getSetupStatus).toHaveBeenCalled());

    answer();
    const responses = await visits;

    expect(responses.map((r) => r?.headers.get('location'))).toEqual(
      Array(3).fill(TO_SETUP),
    );
    expect(getSetupStatus).toHaveBeenCalledTimes(1);
  });

  test('a finished setup is asked about once for requests that follow', async () => {
    expect(await locationsOf(3)).toEqual([null, null, null]);
    expect(getSetupStatus).toHaveBeenCalledTimes(1);
  });

  // The proxy and the pages are built apart, so each loads its own module.
  test('a second copy of the module has the same answer', async () => {
    await visit();
    vi.resetModules();
    const copy = await import('@/core/server/actions/isSetupComplete');

    expect(await copy.isSetupComplete()).toBe(true);
    expect(getSetupStatus).toHaveBeenCalledTimes(1);
  });

  test('an unfinished setup is asked about every time', async () => {
    getSetupStatus.mockResolvedValue(setupStatus(false));

    expect(await locationsOf(3)).toEqual(Array(3).fill(TO_SETUP));
    expect(getSetupStatus).toHaveBeenCalledTimes(3);
  });

  test.each([
    { engine: 'a silent', failure: new EngineUnreachableError() },
    { engine: 'a failing', failure: new Error('500') },
  ])('$engine engine is asked every time', async ({ failure }) => {
    getSetupStatus.mockRejectedValue(failure);
    await locationsOf(3);
    getSetupStatus.mockResolvedValue(setupStatus(false));

    expect(await locationsOf(1)).toEqual([TO_SETUP]);
    expect(getSetupStatus).toHaveBeenCalledTimes(4);
  });

  test.each(['/login', '/setup', '/setup/welcome'])(
    '%s asks again, and an unfinished answer is forgotten',
    async (path) => {
      await visit();
      getSetupStatus.mockResolvedValue(setupStatus(false));

      await proxy(request(path), undefined as never);

      expect(await locationsOf(1)).toEqual([TO_SETUP]);
      expect(getSetupStatus).toHaveBeenCalledTimes(3);
    },
  );

  test.each([
    { last: 'the old answer', order: [1, 0] },
    { last: 'the new answer', order: [0, 1] },
  ])(
    'a sign-in during an open request asks again, with $last coming last',
    async ({ order }) => {
      const answers: (() => void)[] = [];
      for (const complete of [true, false]) {
        getSetupStatus.mockReturnValueOnce(
          new Promise((resolve) => {
            answers.push(() => resolve(setupStatus(complete)));
          }),
        );
      }
      const visits = [visit()];
      await vi.waitFor(() => expect(getSetupStatus).toHaveBeenCalledTimes(1));
      visits.push(proxy(request('/login'), undefined as never));
      await vi.waitFor(() => expect(getSetupStatus).toHaveBeenCalledTimes(2));

      for (const turn of order) {
        answers[turn]?.();
        await visits[turn];
      }
      getSetupStatus.mockResolvedValue(setupStatus(false));

      expect(await locationsOf(1)).toEqual([TO_SETUP]);
    },
  );

  test('an older request that settles leaves the newer one shared', async () => {
    const answers: (() => void)[] = [];
    getSetupStatus.mockImplementation(
      () =>
        new Promise((resolve) => {
          answers.push(() => resolve(setupStatus(true)));
        }),
    );
    const older = visit();
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    const newer = proxy(request('/login'), undefined as never);
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[0]?.();
    await older;

    const third = visit();
    // A third request would have been sent by now.
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(answers).toHaveLength(2);
    answers.forEach((answer) => answer());
    await Promise.all([newer, third]);
  });

  test('an engine reset to empty is met once the answer has aged', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    await visit();
    getSetupStatus.mockResolvedValue(setupStatus(false));

    now = SETUP_COMPLETE_TTL_MS - 1;
    expect(await locationsOf(1)).toEqual([null]);

    now = SETUP_COMPLETE_TTL_MS;
    expect(await locationsOf(1)).toEqual([TO_SETUP]);
  });
});

describe('a recovery session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSetupStatus.mockResolvedValue(setupStatus(true));
    authMiddleware.mockResolvedValue(NextResponse.next());
    getToken.mockResolvedValue({
      accessToken: 'recovery-jwt',
      recoverySession: true,
    });
  });

  test.each([
    '/',
    '/sources',
    '/settings/admin',
    '/account',
    '/observe/search',
  ])('is held to its own screen from %s, with no dfe_token', async (path) => {
    const response = await proxy(request(path), undefined as never);

    expect(response.headers.get('location')).toBe('http://localhost/recovery');
    expect(response.cookies.get('dfe_token')).toBeUndefined();
  });

  test('reaches /recovery itself, which guards itself in its layout', async () => {
    const response = await proxy(request('/recovery'), undefined as never);

    expect(response.headers.get('location')).toBeNull();
    expect(authMiddleware).not.toHaveBeenCalled();
  });
});
