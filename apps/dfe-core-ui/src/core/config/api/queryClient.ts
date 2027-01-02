import { QueryClient } from '@tanstack/react-query';
import { ApiError, ApiTimeoutError, getApiErrorResponseBody } from './client';

/** At most this many retries, so an engine fault reaches the screen within about a second. */
const MAX_QUERY_RETRIES = 1;
/** Ask this many times at most while the engine says it is loading, about ten minutes at the wait below. */
const MAX_LOADING_RETRIES = 20;
const LOADING_WAIT_S = 30;
const MIN_LOADING_WAIT_S = 5;

/** The engine is still working the rules out after a restart, so asking again will answer. */
export const isFeedsLoading = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  error.status === 503 &&
  getApiErrorResponseBody(error)?.code === 'feeds_loading';

/**
 * Whether a failed read is worth asking again.
 *
 * A dropped connection or a 5xx may clear, and a 401 has already refreshed the
 * token by the time it lands here. Every other 4xx is the engine's answer, and
 * a missed deadline may be a scan still running, which a second ask would double.
 */
export const shouldRetryQuery = (
  failureCount: number,
  error: unknown,
): boolean => {
  if (isFeedsLoading(error)) return failureCount < MAX_LOADING_RETRIES;
  if (failureCount >= MAX_QUERY_RETRIES) return false;
  if (error instanceof ApiTimeoutError) return false;
  if (!(error instanceof ApiError)) return true;
  return error.status === 401 || error.status >= 500;
};

/** Milliseconds before the next ask: the engine's own wait while it loads, else backoff. */
export const queryRetryDelay = (
  failureCount: number,
  error: unknown,
): number => {
  if (!isFeedsLoading(error)) return Math.min(1000 * 2 ** failureCount, 30_000);
  const wait = error.retryAfter ?? LOADING_WAIT_S;
  return Math.max(wait, MIN_LOADING_WAIT_S) * 1000;
};

/** The console's one query client, so every read shares the retry policy. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetryQuery, retryDelay: queryRetryDelay },
    },
  });
