'use client';

import {
  isRecoverySession,
  RECOVERY_PATH,
  SESSION_AUTH_REFRESH_INTERVAL_MS,
} from '@/core/config/authSession';
import { isNoAuthRoute } from '@/core/config/isNoAuthRoute';
import { useAuthStore } from '@/core/stores/authStore';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** Polls `/auth/me` on an env-backed interval. Session stays on SessionAuthBridge + NextAuth provider. */
export const AuthStoreSync = () => {
  const pathname = usePathname();
  const refreshAuth = useAuthStore((state) => state.refreshAuth);
  const { data: session } = useSession();
  // The path covers a hard load, before the session has arrived to say so.
  const recovery =
    pathname === RECOVERY_PATH || isRecoverySession(session ?? null);

  useEffect(() => {
    // The engine answers a recovery session's /auth/me with 403.
    if (recovery || isNoAuthRoute(pathname)) {
      return;
    }

    void refreshAuth({ force: true });

    const intervalId = window.setInterval(() => {
      void refreshAuth({ force: true });
    }, SESSION_AUTH_REFRESH_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [pathname, refreshAuth, recovery]);

  return null;
};
