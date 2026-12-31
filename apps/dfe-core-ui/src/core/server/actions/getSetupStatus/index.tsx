import { API_CONFIG } from '@/core/config/api/endpoints';
import {
  ENGINE_CALL_TIMEOUT_MS,
  GATEWAY_UNAVAILABLE_STATUSES,
} from '@/core/config/engineTimeout';
import { TFetchSetupStatusResponse } from '@/core/hooks/useFetchSetupStatus/types';

/** No engine URL configured: a broken deployment, never a transient failure. */
export class MissingApiUrlError extends Error {
  constructor() {
    super('Neither INTERNAL_API_URL nor NEXT_PUBLIC_API_URL is set');
    this.name = 'MissingApiUrlError';
  }
}

/**
 * The engine did not answer: the connection failed, it said nothing within
 * ENGINE_CALL_TIMEOUT_MS, or the gateway in front of it returned 502, 503 or
 * 504. The message carries no address, because it can reach the screen.
 */
export class EngineUnreachableError extends Error {
  constructor(options?: ErrorOptions) {
    super('The DFE engine did not answer', options);
    this.name = 'EngineUnreachableError';
  }
}

export const getSetupStatus = async (): Promise<TFetchSetupStatusResponse> => {
  // Server-side fetch: INTERNAL_API_URL is read at request time, while
  // NEXT_PUBLIC_API_URL is inlined at build (the container bakes "").
  const baseUrl =
    process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!baseUrl) {
    throw new MissingApiUrlError();
  }

  // One deadline for the headers and the body, so an engine that stalls after
  // its status line is cut off too.
  const signal = AbortSignal.timeout(ENGINE_CALL_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${API_CONFIG.auth.setupStatus}`, {
      cache: 'no-store',
      signal,
    });
  } catch (cause) {
    throw new EngineUnreachableError({ cause });
  }

  if (GATEWAY_UNAVAILABLE_STATUSES.has(response.status)) {
    throw new EngineUnreachableError();
  }

  if (!response.ok) {
    throw new Error(
      `Failed to fetch setup status (${response.status} ${response.statusText})`,
    );
  }

  let body: TFetchSetupStatusResponse;
  try {
    body = (await response.json()) as TFetchSetupStatusResponse;
  } catch (cause) {
    if (signal.aborted) {
      throw new EngineUnreachableError({ cause });
    }
    throw cause;
  }

  // Without a yes or no here the login page would render nothing at all.
  if (typeof body?.initial_setup?.complete !== 'boolean') {
    throw new Error('The setup status holds no initial_setup.complete');
  }
  return body;
};
