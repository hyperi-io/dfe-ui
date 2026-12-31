import { SESSION_CHECK_INTERVAL_MS } from '@/core/config/authSession';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render } from '@testing-library/react';
import { signOut, useSession } from 'next-auth/react';
import { isValidElement, Suspense, type ReactElement } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AuthSessionMonitor } from '.';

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
    vi.clearAllMocks();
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
