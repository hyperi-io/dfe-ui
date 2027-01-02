import {
  ENGINE_READ_DEADLINE_MS,
  ENGINE_WRITE_DEADLINE_MS,
} from '@/core/config/engineTimeout';
import type { components, paths } from '@repo/dfe-engine-types';
import type {
  DfeClientHttpMethod,
  DfeClientOperationFor,
  DfeClientPageItem,
  DfeClientRequestOptions,
  DfeClientReviewableBody,
  DfeClientSuccessResponseBody,
} from './client.types';
import { fetchAllPages, MAX_PAGE_SIZE } from './pagination';

/** The engine's `:path` route params, whose value spans several segments. */
const MULTI_SEGMENT_PARAMS = new Set(['schema_path', 'label']);

/** One segment. A `.` or `..` is refused, since URL parsing resolves it even percent-encoded. */
const encodeSegment = (segment: string): string => {
  if (segment === '.' || segment === '..') {
    throw new Error(`"${segment}" cannot name a resource`);
  }
  return encodeURIComponent(segment);
};

/**
 * A path param as URL path segments: `#`, `?`, `%` or `/` in a raw name would
 * end or reshape the path and send the request to another resource.
 */
const encodePathParam = (key: string, value: string): string =>
  MULTI_SEGMENT_PARAMS.has(key)
    ? value.split('/').map(encodeSegment).join('/')
    : encodeSegment(value);

/** A fetch or body read cut off by an abort signal, which rejects with the signal's reason. */
const isAbort = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === 'AbortError' || error.name === 'TimeoutError');

/** Gives up one caller's wait on `work`, which carries on for any other. */
const unlessAborted = <T>(work: T | Promise<T>, signal?: AbortSignal | null) =>
  new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal?.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
    Promise.resolve(work)
      .then(resolve, reject)
      .finally(() => signal?.removeEventListener('abort', abort));
  });

/** Replaces {param} segments in path with values from params. */
function applyPathParams(
  path: string,
  pathParams?: Record<string, string>,
): string {
  if (!pathParams) return path;
  return path.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = pathParams[key];
    return value === undefined ? `{${key}}` : encodePathParam(key, value);
  });
}

/** Builds URL with optional query string. */
function buildUrl(
  base: string,
  path: string,
  query?: Record<string, unknown>,
): string {
  const url = new URL(path, base);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) {
        for (const item of v) {
          if (item !== undefined && item !== null) {
            url.searchParams.append(k, String(item));
          }
        }
        continue;
      }
      url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

/**
 * Header params as string headers, dropping the ones that are not set.
 *
 * A header the caller has no value for must be absent rather than sent as the
 * literal "null" - an optimistic-concurrency write with no revision in hand is
 * an unguarded write, which the engine accepts, whereas `If-Match: null` is a
 * revision that matches nothing.
 */
function definedHeaders(
  headerParams?: Record<string, unknown>,
): Record<string, string> {
  if (!headerParams) return {};
  const entries = Object.entries(headerParams).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  );
  return Object.fromEntries(entries.map(([k, v]) => [k, String(v)]));
}

type ApiClientConfig = {
  baseUrl: string;
  getAuthHeaders?: () => HeadersInit | Promise<HeadersInit>;
  onUnauthorized?: () => void | Promise<void>;
  /** The engine refused the account until it changes an issued password. */
  onPasswordChangeRequired?: () => void | Promise<void>;
  fetch?: typeof fetch;
};

/** The engine's code for an account refused until it changes an issued password. */
const PASSWORD_CHANGE_REQUIRED_CODE = 'password_change_required';

/**
 * Type-safe API client for the DFE Engine API.
 * Request bodies, query/path params, and response data are inferred from @repo/dfe-engine-types.
 */
export function createApiClient(config: ApiClientConfig) {
  const {
    baseUrl,
    getAuthHeaders,
    onUnauthorized,
    onPasswordChangeRequired,
    fetch: customFetch,
  } = config;

  async function send<
    Path extends keyof paths,
    Method extends DfeClientHttpMethod,
  >(
    path: Path,
    method: Method,
    options?: DfeClientRequestOptions<Path, Method>,
  ): Promise<{
    data: DfeClientSuccessResponseBody<DfeClientOperationFor<Path, Method>>;
    headers: Headers;
  }> {
    const { pathParams, queryParams, headerParams, body, signal, deadlineMs } =
      (options ?? {}) as DfeClientRequestOptions<Path, Method> & {
        signal?: AbortSignal;
        deadlineMs?: number;
      };
    if (signal?.aborted) {
      throw new DOMException('Request was aborted', 'AbortError');
    }
    const resolvedPath = applyPathParams(
      path as string,
      pathParams as Record<string, string> | undefined,
    );
    const url = buildUrl(
      baseUrl,
      resolvedPath,
      queryParams as Record<string, unknown> | undefined,
    );

    const formDataBody =
      typeof FormData !== 'undefined' &&
      body != null &&
      typeof body === 'object' &&
      (body as object) instanceof FormData
        ? (body as FormData)
        : undefined;

    const hasJsonBody = body !== undefined && method !== 'get';

    // One deadline for the session, the headers and the body, so a silent peer
    // ends in an error rather than a spinner.
    const allowedMs =
      deadlineMs ??
      (method === 'get' ? ENGINE_READ_DEADLINE_MS : ENGINE_WRITE_DEADLINE_MS);
    const deadline = AbortSignal.timeout(allowedMs);
    const abortSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const timedOut = (error: unknown) =>
      deadline.aborted && !signal?.aborted && isAbort(error)
        ? new ApiTimeoutError(allowedMs, { cause: error })
        : error;

    const session = await unlessAborted(getAuthHeaders?.(), abortSignal).catch(
      (error: unknown) => {
        throw timedOut(error);
      },
    );

    const headers: HeadersInit = {
      ...(hasJsonBody &&
        formDataBody === undefined && { 'Content-Type': 'application/json' }),
      ...session,
      // Last, so an operation's own declared header wins. Only headers the spec
      // declares on that operation are expressible, so this cannot shadow
      // Authorization by accident.
      ...definedHeaders(headerParams as Record<string, unknown> | undefined),
    };

    const init: RequestInit = {
      method: method.toUpperCase(),
      headers,
      ...(hasJsonBody && {
        body: formDataBody ?? JSON.stringify(body),
      }),
      signal: abortSignal,
    };

    try {
      return await exchange<Path, Method>(url, init, resolvedPath);
    } catch (error) {
      throw timedOut(error);
    }
  }

  async function exchange<
    Path extends keyof paths,
    Method extends DfeClientHttpMethod,
  >(
    url: string,
    init: RequestInit,
    resolvedPath: string,
  ): Promise<{
    data: DfeClientSuccessResponseBody<DfeClientOperationFor<Path, Method>>;
    headers: Headers;
  }> {
    const fetchFn = customFetch ?? globalThis.fetch;
    const res = await fetchFn(url, init);
    type Body = DfeClientSuccessResponseBody<
      DfeClientOperationFor<Path, Method>
    >;
    const empty = { data: undefined as unknown as Body, headers: res.headers };

    // The browser follows the proxy's login redirect itself, so a response that
    // was redirected answered for a request the engine never saw.
    if (res.ok && res.redirected) {
      throw new ApiError(
        res.status,
        res.statusText,
        invalidResponse(
          res.status,
          `The request was redirected to ${res.url} and never reached the engine.`,
        ),
      );
    }

    // 204 No Content - no body to parse
    if (res.status === 204) {
      return empty;
    }

    if (!res.ok) {
      const text = await res.text();
      let detail: unknown = text;
      try {
        detail = JSON.parse(text);
      } catch {
        // A proxy can answer a guarded write with a bare 412 and no JSON body,
        // and the status still has to reach the caller. An HTML page is the UI
        // host answering in the engine's place, and it is never the message.
        const contentType = res.headers.get('Content-Type');
        detail =
          isHtml(contentType) && text.trim() !== ''
            ? invalidResponse(
                res.status,
                notJsonMessage(res.status, contentType),
              )
            : text;
      }

      if (res.status === 401) {
        const isAuthRefreshRequest = resolvedPath.endsWith('/auth/refresh');
        if (!isAuthRefreshRequest) {
          await unlessAborted(onUnauthorized?.(), init.signal);
        }
      }

      const error = new ApiError(
        res.status,
        res.statusText,
        detail,
        Number(res.headers.get('Retry-After')) || undefined,
      );
      if (
        res.status === 403 &&
        getApiErrorResponseBody(error)?.code === PASSWORD_CHANGE_REQUIRED_CODE
      ) {
        await onPasswordChangeRequired?.();
      }

      throw error;
    }

    const contentType = res.headers.get('Content-Type');
    if (contentType?.includes('application/json')) {
      return { data: (await res.json()) as Body, headers: res.headers };
    }

    // Every engine 2xx is JSON or an empty body, so a page here is the proxy
    // answering in its place.
    const text = await res.text();
    if (text.trim() === '') {
      return empty;
    }

    throw new ApiError(
      res.status,
      res.statusText,
      invalidResponse(res.status, notJsonMessage(res.status, contentType)),
    );
  }

  async function request<
    Path extends keyof paths,
    Method extends DfeClientHttpMethod,
  >(
    path: Path,
    method: Method,
    options?: DfeClientRequestOptions<Path, Method>,
  ): Promise<
    DfeClientSuccessResponseBody<DfeClientOperationFor<Path, Method>>
  > {
    return (await send(path, method, options)).data;
  }

  return {
    request,

    /**
     * A read whose revision travels in the `ETag` header rather than the body.
     *
     * `etag` is null when the header is absent or the browser may not read it,
     * which a cross-origin engine that does not expose `ETag` causes.
     */
    async getWithEtag<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'get'>,
    ): Promise<{
      data: DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'get'>>;
      etag: string | null;
    }> {
      const { data, headers } = await send(path, 'get', options);
      return { data, etag: headers.get('ETag') };
    },

    /**
     * A write answered with the resource itself or with nothing, so the engine
     * says in headers that it went to a review branch. The answer then carries
     * the review fields a write result does.
     */
    async writeReviewable<
      Path extends keyof paths,
      Method extends 'post' | 'put' | 'patch' | 'delete',
    >(
      path: Path,
      method: Method,
      options?: DfeClientRequestOptions<Path, Method>,
    ): Promise<
      DfeClientReviewableBody<
        DfeClientSuccessResponseBody<DfeClientOperationFor<Path, Method>>
      >
    > {
      const { data, headers } = await send(path, method, options);
      const answer =
        headers.get('X-DFE-Review-Required') === 'true'
          ? {
              ...(data as object | undefined),
              review_required: true,
              pr_url: headers.get('X-DFE-PR-Url'),
            }
          : data;
      return answer as DfeClientReviewableBody<
        DfeClientSuccessResponseBody<DfeClientOperationFor<Path, Method>>
      >;
    },

    get<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'get'>,
    ): Promise<
      DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'get'>>
    > {
      return request(path, 'get', options);
    },

    /**
     * Every item of a list, read in pages of the largest size the engine allows
     * until `next_page_token` runs out. For a list the console shows whole.
     */
    getAll<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'get'>,
    ): Promise<
      DfeClientPageItem<
        DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'get'>>
      >[]
    > {
      return fetchAllPages(
        (page_token) =>
          request(path, 'get', {
            ...options,
            queryParams: {
              ...(options?.queryParams as object | undefined),
              page_size: MAX_PAGE_SIZE,
              page_token,
            },
          } as unknown as DfeClientRequestOptions<Path, 'get'>) as Promise<{
            items: unknown[];
            next_page_token?: string | null;
          }>,
      ) as Promise<
        DfeClientPageItem<
          DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'get'>>
        >[]
      >;
    },

    post<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'post'>,
    ): Promise<
      DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'post'>>
    > {
      return request(path, 'post', options);
    },

    put<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'put'>,
    ): Promise<
      DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'put'>>
    > {
      return request(path, 'put', options);
    },

    delete<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'delete'>,
    ): Promise<
      DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'delete'>>
    > {
      return request(path, 'delete', options);
    },

    patch<Path extends keyof paths>(
      path: Path,
      options?: DfeClientRequestOptions<Path, 'patch'>,
    ): Promise<
      DfeClientSuccessResponseBody<DfeClientOperationFor<Path, 'patch'>>
    > {
      return request(path, 'patch', options);
    },
  };
}

/* import-scope-drift-disable - (exported for tests) */
/** Extracts a user-facing message from an error detail: a problem's `detail`, else its `title`. */
export function getErrorMessage(detail: unknown): string {
  if (detail != null) {
    if (typeof detail === 'string') return detail;
    if (typeof detail === 'object') {
      const { detail: text, title } = detail as {
        detail?: unknown;
        title?: unknown;
      };
      if (typeof text === 'string' && text) return text;
      if (typeof title === 'string' && title) return title;
    }
  }
  return String(detail);
}
/* import-scope-drift-enable */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly detail: unknown,
    /** The answer's `Retry-After`, in seconds. */
    public readonly retryAfter?: number,
  ) {
    const message = getErrorMessage(detail) || statusText;
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.statusText = statusText;
    this.detail = detail;
  }
}

/** The engine did not answer a browser call within its deadline. */
export class ApiTimeoutError extends Error {
  constructor(deadlineMs: number, options?: ErrorOptions) {
    super(`The engine did not answer in ${deadlineMs / 1000} s`, options);
    this.name = 'ApiTimeoutError';
  }
}

/**
 * The engine's RFC 9457 problem+json body: `title`, `status`, `detail` and a
 * stable `code`, with `errors[]` for refused fields. A problem can carry
 * further members, such as `head` on a 409.
 */
export type ApiErrorResponseBody = components['schemas']['Problem'];

/** Media types are case-insensitive (RFC 9110). */
const isHtml = (contentType: string | null) =>
  contentType?.toLowerCase().includes('text/html') === true;

/** Short enough to follow "Usage could not be read: " on one dashboard line. */
const notJsonMessage = (status: number, contentType: string | null) =>
  isHtml(contentType)
    ? `The server answered ${status} with a web page, not data.`
    : `The server answered ${status} with ${contentType ?? 'no content type'}, not data.`;

/** A problem the client raises itself for an answer the engine did not send. */
const invalidResponse = (
  status: number,
  detail: string,
): ApiErrorResponseBody => ({
  type: 'about:blank',
  title: 'Invalid response',
  status,
  detail,
  code: 'invalid_response',
});

/** Parsed problem+json body from a failed request (`ApiError.detail`). */
export function getApiErrorResponseBody(
  error: unknown,
): ApiErrorResponseBody | null {
  if (!(error instanceof ApiError)) return null;
  const { detail } = error;
  if (detail == null || typeof detail !== 'object') return null;
  if (
    !('title' in detail) ||
    typeof (detail as { title: unknown }).title !== 'string'
  ) {
    return null;
  }
  return detail as ApiErrorResponseBody;
}

/**
 * The field-level lines behind the summary, each prefixed by the field it names.
 *
 * The summary alone is often a count - "3 validation error(s)" - so dropping
 * this array leaves the user with no way to know which field the engine
 * refused.
 */
export function getApiErrorFieldMessages(error: unknown): string[] {
  const body = getApiErrorResponseBody(error);
  const errors = Array.isArray(body?.errors) ? body.errors : [];
  return [
    ...errors
      .filter((detail) => typeof detail?.detail === 'string' && detail.detail)
      .map((detail) =>
        detail.field ? `${detail.field}: ${detail.detail}` : detail.detail,
      ),
    ...sqlErrorMessages(body),
  ];
}

/** What is wrong with a rule's SQL, which the engine gives beside the summary. */
function sqlErrorMessages(body: ApiErrorResponseBody | null): string[] {
  const errors: unknown = body?.sql_errors;
  if (!Array.isArray(errors)) return [];
  return errors
    .map((error) => (error as { message?: unknown } | null)?.message)
    .filter(
      (message): message is string =>
        typeof message === 'string' && !!message && message !== body?.detail,
    );
}

/** The summary and the per-field lines of a failed request, as the schema forms show them. */
export function getApiErrorSummary(error: unknown): {
  message: string;
  errors: { message: string }[];
} {
  const body = getApiErrorResponseBody(error);
  return {
    // A timeout or a network failure has no body, and a problem may carry only a title.
    message:
      body?.detail ||
      body?.title ||
      (error instanceof Error && error.message) ||
      'An unexpected error occurred',
    errors: (body?.errors ?? []).map(({ detail }) => ({ message: detail })),
  };
}

/** The refused fields as form field errors, each name split from the engine's dotted path; a refusal that names no field is left out. */
export function getApiErrorFields(
  error: unknown,
): { name: string[]; errors: string[] }[] {
  const errors = getApiErrorResponseBody(error)?.errors;
  if (!Array.isArray(errors)) return [];
  const byField = new Map<string, string[]>();
  for (const detail of errors) {
    if (!detail?.field || typeof detail.detail !== 'string') continue;
    byField.set(detail.field, [
      ...(byField.get(detail.field) ?? []),
      detail.detail,
    ]);
  }
  return Array.from(byField, ([field, messages]) => ({
    name: field.split('.'),
    errors: messages,
  }));
}

/** A write refused because the resource moved since it was read. */
export type ApiWriteConflict = {
  message: string;
  /** The revision to re-read against, so recovering costs no extra round trip. */
  head: string;
  /** The stale revision that was sent, when the engine reports it. */
  current?: string;
};

/** The git server never confirmed the push, so the write may have landed. */
export const isChangeUnconfirmed = (error: unknown) =>
  getApiErrorResponseBody(error)?.code === 'change_unconfirmed';

/**
 * The engine's two answers for a revision that moved: `stale_etag` where an
 * `If-Match` is checked before anything is attempted, and `conflict` where a
 * commit loses a race. Both carry the head to re-read against.
 */
const STALE_REVISION_CODES: ReadonlySet<string> = new Set([
  'conflict',
  'stale_etag',
]);

/**
 * A stale-revision refusal, or null for every other failure.
 *
 * The status alone will not do: the app surface also answers 409 for
 * `review_required`, `single_instance_app` and `scaling_unsupported`, none of
 * which a re-read fixes. The code alone will not do either, because a duplicate
 * source name is `conflict` too. A revision to retry against is what separates
 * them, so the head is required rather than optional.
 */
export function getApiWriteConflict(error: unknown): ApiWriteConflict | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status !== 409 && error.status !== 412) return null;
  const body = getApiErrorResponseBody(error);
  const message = body?.detail ?? body?.title;
  if (!body || !message) return null;
  if (!body.code || !STALE_REVISION_CODES.has(body.code)) return null;
  const head = body.head;
  if (typeof head !== 'string' || head === '') return null;
  const current = body.current;
  return {
    message,
    head,
    ...(typeof current === 'string' && current !== '' && { current }),
  };
}
