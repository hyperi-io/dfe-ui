'use client';

import {
  isRecoverySession,
  RECOVERY_PATH,
  SESSION_CHECK_INTERVAL_MS,
  shouldRefreshAccessToken,
} from '@/core/config/authSession';
import { isNoAuthRoute } from '@/core/config/isNoAuthRoute';
import { loginRedirectPath, pathWithSearch } from '@/core/config/loginCallback';
import { useRefreshToken } from '@/core/hooks/useRefreshToken';
import { navigateWithReload } from '@/core/utils/navigation';
import { signOut, useSession } from 'next-auth/react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

/** Keeps the API access token fresh and signs out only when refresh fails. */
export const AuthSessionMonitor = () => (
  <Suspense fallback={null}>
    <AuthSessionMonitorInner />
  </Suspense>
);

const AuthSessionMonitorInner = () => {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const callbackPath = pathWithSearch(
    pathname,
    searchParams.size > 0 ? `?${searchParams.toString()}` : '',
  );
  const { mutateAsync: refreshToken, isPending: isRefreshing } =
    useRefreshToken();

  const refreshInFlight = useRef(false);
  const signingOut = useRef(false);
  const lastRefreshAttemptAt = useRef<number | undefined>(undefined);
  // The renewed expiry stands in only while the session still shows the old one.
  const renewal = useRef<{ from?: number; to?: number }>(undefined);
  const scheduledFor = useRef<string>(undefined);
  const userId = session?.user?.id;

  const accessToken = session?.user?.accessToken;
  const accessTokenExpiresAt = session?.accessTokenExpiresAt;
  const sessionError = session?.error;
  const recovery = isRecoverySession(session);
  const [scheduledCheck, setScheduledCheck] = useState(0);

  useEffect(() => {
    if (status !== 'authenticated' || isNoAuthRoute(pathname)) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setScheduledCheck((value) => value + 1);
    }, SESSION_CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [status, pathname]);

  useEffect(() => {
    if (status !== 'authenticated' || isNoAuthRoute(pathname)) {
      return;
    }

    // A failed sign-out leaves the guard down, so the next check tries again.
    const endSession = (callbackUrl: string) => {
      if (signingOut.current) {
        return;
      }
      signingOut.current = true;
      void signOut({ callbackUrl })
        .catch(() => undefined)
        .finally(() => {
          signingOut.current = false;
        });
    };

    // Another tab signed in with a recovery credential: the engine refuses this page and the refresh.
    if (recovery) {
      const expired =
        sessionError === 'AccessTokenExpired' ||
        (accessTokenExpiresAt !== undefined &&
          Date.now() >= accessTokenExpiresAt);
      // A recovery session can't be renewed, so its form is no use once expired.
      if (expired) {
        endSession(loginRedirectPath('/'));
      } else if (pathname !== RECOVERY_PATH) {
        navigateWithReload(RECOVERY_PATH);
      }
      return;
    }

    if (!accessToken) {
      endSession(loginRedirectPath(callbackPath));
      return;
    }

    if (scheduledFor.current !== userId) {
      scheduledFor.current = userId;
      lastRefreshAttemptAt.current = undefined;
      renewal.current = undefined;
    }

    if (
      !shouldRefreshAccessToken({
        accessTokenExpiresAt,
        sessionError,
        lastRefreshAttemptAt: lastRefreshAttemptAt.current,
        knownExpiresAt:
          renewal.current?.from === accessTokenExpiresAt
            ? renewal.current?.to
            : undefined,
      })
    ) {
      return;
    }

    if (refreshInFlight.current || isRefreshing) {
      return;
    }

    refreshInFlight.current = true;
    lastRefreshAttemptAt.current = Date.now();

    void refreshToken()
      .then((renewed) => {
        renewal.current = {
          from: accessTokenExpiresAt,
          to: renewed.accessTokenExpiresAt,
        };
      })
      .catch(() => {
        endSession(loginRedirectPath(callbackPath));
      })
      .finally(() => {
        refreshInFlight.current = false;
      });
  }, [
    accessToken,
    accessTokenExpiresAt,
    sessionError,
    status,
    pathname,
    callbackPath,
    isRefreshing,
    scheduledCheck,
    refreshToken,
    recovery,
    userId,
  ]);

  return null;
};
