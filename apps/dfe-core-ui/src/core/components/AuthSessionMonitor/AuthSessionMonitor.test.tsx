import { SESSION_CHECK_INTERVAL_MS } from '@/core/config/authSession';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render } from '@testing-library/react';
import { getSession, signOut, useSession } from 'next-auth/react';
import { isValidElement, Suspense, type ReactElement } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AuthSessionMonitor } from '.';

// A module mock gives this file its own graph, so the monitor calls the next-auth fake set here.
vi.mock('@/core/utils/navigation', () => ({ navigateWithReload: vi.fn() }));

describe('AuthSessionMonitor', () => {
  test('wraps useSearchParams in Suspense so Next can prerender /_not-found', () => {
    const tree = AuthSessionMonitor();
    expect(isValidElement(tree)).toBe(true);
    expect((tree as ReactElement).type).toBe(Suspense);
  });

  const { wrapper } = buildTestWrapper().withReactQuery();
  const signedIn = (session: object) =>
    vi.mocked(useSession).mockReturnValue({
      data: { expires: '2099-01-01', ...session },
      status: 'authenticated',
      update: vi.fn(),
    } as unknown as ReturnType<typeof useSession>);

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  test.each([
    { who: 'another account', id: 'b' },
    { who: 'a new sign-in of the same account', id: 'a' },
  ])('renews $who by its own expiry', async ({ id }) => {
    vi.useFakeTimers();
    const renew = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', renew);
    vi.mocked(getSession).mockResolvedValue({
      expires: '2099-01-01',
      user: { id: 'a', accessToken: 'renewed' },
      accessTokenExpiresAt: Date.now() + 3_600_000,
    });
    const expiringSoon = (user: string, accessToken: string) =>
      signedIn({
        user: { id: user, accessToken },
        accessTokenExpiresAt: Date.now() + 60_000,
      });
    expiringSoon('a', 'first');
    const view = render(<AuthSessionMonitor />, { wrapper });
    await act(() => vi.advanceTimersByTimeAsync(3 * SESSION_CHECK_INTERVAL_MS));
    expect(renew).toHaveBeenCalledTimes(1);

    expiringSoon(id, 'next');
    view.rerender(<AuthSessionMonitor />);
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(renew).toHaveBeenCalledTimes(2);
  });

  test('signs out a recovery session once it has expired', () => {
    vi.mocked(signOut).mockResolvedValue(undefined);
    signedIn({
      user: { accessToken: 'token' },
      recoverySession: true,
      accessTokenExpiresAt: Date.now() - 1,
    });

    render(<AuthSessionMonitor />, { wrapper });

    expect(signOut).toHaveBeenCalledWith({
      callbackUrl: '/login?callbackUrl=%2F',
    });
  });

  test('tries a failed sign-out again at the next check', async () => {
    vi.useFakeTimers();
    vi.mocked(signOut).mockRejectedValue(new Error('offline'));
    signedIn({ user: {} });

    render(<AuthSessionMonitor />, { wrapper });
    await act(() => vi.advanceTimersByTimeAsync(SESSION_CHECK_INTERVAL_MS));

    expect(signOut).toHaveBeenCalledTimes(2);
  });
});
