/** @vitest-environment node */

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

  test.each([
    ['a used token', 401, { detail: 'That is not an unused recovery token' }],
    ['a throttled caller', 429, { detail: 'Too many failed attempts' }],
  ])("throws the engine's reason for %s", async (_case, status, body) => {
    await expect(
      authorizeRecoveryToken('t', 'http://engine', {}, answer(status, body)),
    ).rejects.toThrow(body.detail);
  });

  test('asks nothing for an empty token', async () => {
    const fetchImpl = answer(200, {});

    expect(
      await authorizeRecoveryToken('', 'http://engine', {}, fetchImpl),
    ).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
