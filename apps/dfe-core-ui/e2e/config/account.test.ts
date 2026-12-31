import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  actAs,
  forgetAccounts,
  forgetEngineToken,
  passwordChanged,
  setupComplete,
  signIn,
} from './account';

let sent: { username: string; password: string }[] = [];

const answer = (extra: Record<string, unknown> = {}) =>
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string));
    return Response.json({
      access_token: `token-${sent.length}`,
      expires_in: 3600,
      ...extra,
    });
  });

beforeEach(() => {
  sent = [];
  forgetAccounts();
  vi.stubEnv('E2E_ADMIN_PASSWORD', 'issued');
  vi.stubEnv('E2E_ADMIN_NEW_PASSWORD', 'replaced');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('signIn', () => {
  it('follows the current account, and a reset goes back to the seeded one', async () => {
    answer();

    actAs('operator');
    await signIn('http://engine');
    await signIn('http://engine');
    forgetEngineToken();
    await signIn('http://engine');

    expect(sent.map((body) => body.username)).toEqual([
      'operator',
      'initial_user',
    ]);
  });

  it('sends the new password after a change, and the first one after a reset', async () => {
    answer();

    await signIn('http://engine');
    passwordChanged('initial_user');
    await signIn('http://engine');
    forgetAccounts();
    await signIn('http://engine');

    expect(sent.map((body) => body.password)).toEqual([
      'issued',
      'replaced',
      'issued',
    ]);
  });

  it('signs in again once the token is about to expire', async () => {
    vi.useFakeTimers();
    answer();

    await signIn('http://engine');
    vi.advanceTimersByTime(3_541_000);

    expect(await signIn('http://engine')).toBe('token-2');
  });

  it('stops on an account that still has to change its password', async () => {
    answer({ password_change_required: true });

    await expect(signIn('http://engine')).rejects.toThrow('issued password');
  });
});

describe('setupComplete', () => {
  it.each([true, false])('reads complete=%s', (complete) => {
    expect(setupComplete(200, { initial_setup: { complete } })).toBe(complete);
  });

  it.each([
    [503, { initial_setup: { complete: false } }],
    [200, '<html>'],
    [200, null],
  ])('throws on %s %j, which says neither', (status, json) => {
    expect(() => setupComplete(status, json)).toThrow('setup-status');
  });
});
