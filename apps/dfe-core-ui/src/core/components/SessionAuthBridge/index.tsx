'use client';

import { setCachedSession } from '@/core/auth/cachedSession';
import { useAuthStore } from '@/core/stores/authStore';
import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useEffect, useRef } from 'react';

/** Keeps zustand + in-memory session cache aligned with NextAuth `SessionProvider`. */
export const SessionAuthBridge = () => {
  const { data: session, status } = useSession();
  const queryClient = useQueryClient();
  const userRef = useRef<string>(undefined);

  useEffect(() => {
    if (status === 'loading') {
      return;
    }
    // A session read that fails answers null too, so only another user's sign-in drops this one's data.
    const userId = session?.user?.id;
    const changed =
      !!userId && userRef.current !== undefined && userRef.current !== userId;
    if (userId) userRef.current = userId;
    if (changed) useAuthStore.getState().reset();
    // After the reset, which empties this cache.
    setCachedSession(session ?? null);
    useAuthStore.setState({
      session: session ?? null,
      sessionLastFetchedAt: Date.now(),
    });
    if (changed) {
      queryClient.getMutationCache().clear();
      // Reset rather than removed, so a list on screen is read again as the new user.
      void queryClient.resetQueries();
      // Nothing else reads the next user's roles until the next poll.
      void useAuthStore.getState().refreshAuth({ force: true });
    }
  }, [queryClient, session, status]);

  return null;
};
