'use client';

import { getAccessTokenRefreshInFlight } from '@/core/auth/accessTokenRefreshFlight';
import { getCachedSession } from '@/core/auth/cachedSession';
import { executeAccessTokenRefresh } from '@/core/auth/refreshAccessToken';
import { isRecoverySession } from '@/core/config/authSession';
import { isNoAuthRoute } from '@/core/config/isNoAuthRoute';
import { loginWithNotice } from '@/core/config/loginNotice';
import { signOut } from 'next-auth/react';

let signingOut = false;

export async function handleApiUnauthorized() {
  if (signingOut || typeof window === 'undefined') {
    return;
  }

  // The engine answers a recovery session 401 only once it has ended, and renews none.
  const recovery = isRecoverySession(getCachedSession());

  if (!recovery) {
    const refreshInFlight = getAccessTokenRefreshInFlight();
    if (refreshInFlight) {
      try {
        await refreshInFlight;
        return;
      } catch {
        return;
      }
    }

    try {
      await executeAccessTokenRefresh();
      return;
    } catch {
      // Fall through to sign-out when refresh cannot recover the session.
    }
  }

  const { pathname, search } = window.location;
  if (isNoAuthRoute(pathname)) {
    return;
  }

  signingOut = true;
  const callbackUrl = `${pathname}${search}`;

  try {
    await signOut({
      callbackUrl: recovery
        ? loginWithNotice('recovery-ended')
        : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`,
    });
  } finally {
    signingOut = false;
  }
}
