/**
 * The page the proxy rewrites to, with a 503, when the engine cannot be
 * reached. The proxy serves it with no auth check and no engine call.
 */
export const ENGINE_UNAVAILABLE_PATH = '/engine-unavailable';

/** Tells that page whether the wait for the engine ran out. */
export const ENGINE_TIMED_OUT_HEADER = 'x-dfe-engine-timed-out';
