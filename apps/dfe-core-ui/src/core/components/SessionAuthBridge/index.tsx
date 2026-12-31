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
    const userId = session?.user?.id;
    const changed = userRef.current !== undefined && userRef.current !== userId;
    userRef.current = userId;
    if (changed) {
      queryClient.clear();
      useAuthStore.getState().reset();
    }
    setCachedSession(session ?? null);
    useAuthStore.setState({
      session: session ?? null,
      sessionLastFetchedAt: Date.now(),
    });
    // Nothing else reads the next user's roles until the next poll.
    if (changed && userId !== undefined) {
      void useAuthStore.getState().refreshAuth({ force: true });
    }
  }, [queryClient, session, status]);

  return null;
};
