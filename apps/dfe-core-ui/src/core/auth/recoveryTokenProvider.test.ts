/** @vitest-environment node */

import { ApiTimeoutError } from '@/core/config/api/client';
import { describe, expect, test, vi } from 'vitest';
import { authorizeRecoveryToken } from './recoveryTokenProvider';

const answer = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => Response.json(body, { status }));

describe('authorizeRecoveryToken', () => {
  test('sends the token in the body only and opens a recovery session', async () => {
    const fetchImpl = answer(200, {
      access_token: 'recovery-jwt',
      expires_in: 900,
      user_id: 'recovery-token:00000000',
    });

    const user = await authorizeRecoveryToken(
      'dfe_rt_fake',
      'http://engine',
      { 'X-Forwarded-For': '10.0.0.1' },
      fetchImpl,
    );

    expect(user).toMatchObject({
      accessToken: 'recovery-jwt',
      recoverySession: true,
      roles: [],
    });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://engine/api/v1/auth/recovery/login');
    expect(init?.body).toBe('{"token":"dfe_rt_fake"}');
    expect(init?.headers).toMatchObject({ 'X-Forwarded-For': '10.0.0.1' });
  });

  const session = { access_token: 'jwt', user_id: 'u', expires_in: 900 };

  test.each([
    ['a used token', 401, { detail: 'Not an unused token' }, 'Not an unused'],
    ['a throttled caller', 429, { detail: 'Too many' }, 'Too many'],
    ['a problem with a title only', 503, { title: 'Held' }, 'Held'],
    ['a gateway page', 502, '<html></html>', 'engine is unavailable'],
    ['an empty detail', 401, { detail: '' }, 'did not accept'],
    ['no lifetime', 200, { ...session, expires_in: undefined }, 'without a'],
    ['a page in place of a session', 200, '<html></html>', 'without a'],
  ])('says why %s opens no session', async (_case, status, body, reason) => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      typeof body === 'string'
        ? new Response(body, { status })
        : Response.json(body, { status }),
    );

    await expect(
      authorizeRecoveryToken('t', 'http://engine', {}, fetchImpl),
    ).rejects.toThrow(reason);
  });

  test('reports a deadline passing mid-answer as a timeout', async () => {
    const response = new Response('{');
    vi.spyOn(response, 'json').mockRejectedValue(
      new DOMException('timed out', 'TimeoutError'),
    );

    await expect(
      authorizeRecoveryToken('t', 'http://engine', {}, async () => response),
    ).rejects.toBeInstanceOf(ApiTimeoutError);
  });

  test('asks nothing for an empty token', async () => {
    const fetchImpl = answer(200, {});

    expect(
      await authorizeRecoveryToken('', 'http://engine', {}, fetchImpl),
    ).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
