import { SESSION_AUTH_REFRESH_INTERVAL_MS } from '@/core/config/authSession';
import type { Session } from 'next-auth';
import { getSession } from 'next-auth/react';

let cachedSession: Session | null = null;
let lastFetchedAt: number | null = null;
let loadInFlight: Promise<Session | null> | null = null;
// Moves on at each publish or reset, so a read asked before it is dropped.
let generation = 0;

const isFresh = () =>
  lastFetchedAt != null &&
  Date.now() - lastFetchedAt < SESSION_AUTH_REFRESH_INTERVAL_MS;

export const setCachedSession = (session: Session | null) => {
  generation += 1;
  loadInFlight = null;
  cachedSession = session;
  lastFetchedAt = Date.now();
};

export const resetCachedSession = () => {
  generation += 1;
  cachedSession = null;
  lastFetchedAt = null;
  loadInFlight = null;
};

/** Deduped NextAuth client session fetch — use instead of calling `getSession()` directly. */
export const loadSession = async (options?: {
  force?: boolean;
}): Promise<Session | null> => {
  if (!options?.force && isFresh()) {
    return cachedSession;
  }

  if (loadInFlight) {
    return loadInFlight;
  }

  const asked = generation;
  const load: Promise<Session | null> = getSession({ broadcast: false })
    .then((session) => {
      if (asked !== generation) return cachedSession;
      cachedSession = session;
      lastFetchedAt = Date.now();
      return session;
    })
    .finally(() => {
      if (loadInFlight === load) loadInFlight = null;
    });
  loadInFlight = load;

  return load;
};

/** The session requests are being sent with, without a fetch. */
export const getCachedSession = (): Session | null => cachedSession;

export const getAccessTokenFromCache = (): string | undefined =>
  cachedSession?.user?.accessToken;
