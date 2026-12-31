import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import {
  ApiError,
  ApiTimeoutError,
  createApiClient,
  getApiErrorFieldMessages,
  getApiErrorFields,
  getApiErrorResponseBody,
  getApiErrorSummary,
  getApiWriteConflict,
  getErrorMessage,
} from './client';

const BASE_URL = 'https://api.example.com';

// The deadlines are config, so short ones keep the never-answering cases quick.
vi.mock('@/core/config/engineTimeout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/core/config/engineTimeout')>()),
  ENGINE_READ_DEADLINE_MS: 300,
  ENGINE_WRITE_DEADLINE_MS: 500,
}));

/** A fetch that accepts the request and never answers, or answers headers and stalls the body. */
const silentEngine =
  (stall: 'headers' | 'body') =>
  (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    new Promise((resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      signal?.addEventListener('abort', () => reject(signal.reason));
      if (stall === 'body') {
        const body = new ReadableStream({
          start(controller) {
            signal?.addEventListener('abort', () =>
              controller.error(signal.reason),
            );
          },
        });
        resolve(
          new Response(body, {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
    });

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('createApiClient', () => {
  test('get returns JSON response', async () => {
    const mockResponse = { user_id: 'u1', username: 'admin' };
    server.use(
      http.get(`${BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(mockResponse),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const data = await client.get('/api/v1/auth/me');

    expect(data).toEqual(mockResponse);
  });

  test('patch sends PATCH method, body, and returns JSON', async () => {
    const mockResponse = {
      path: 'aws/cloudtrail',
      current: '1.0.0',
      versions: {},
    };
    let capturedMethod = '';
    let capturedBody: unknown;
    server.use(
      http.patch(
        `${BASE_URL}/api/v1/schemas/definitions/aws/cloudtrail`,
        async ({ request }) => {
          capturedMethod = request.method;
          capturedBody = await request.json();
          return HttpResponse.json(mockResponse);
        },
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const data = await client.patch(
      '/api/v1/schemas/definitions/{schema_path}',
      {
        pathParams: { schema_path: 'aws/cloudtrail' },
        queryParams: { version: '2.1.0' },
        body: { summary: 'updated' },
      },
    );

    expect(capturedMethod).toBe('PATCH');
    expect(capturedBody).toEqual({ summary: 'updated' });
    expect(data).toEqual(mockResponse);
  });

  test('post sends body and returns JSON', async () => {
    const mockResponse = {
      access_token: 'token',
      token_type: 'bearer',
      expires_in: 3600,
      user_id: 'u1',
      roles: ['admin'],
    };
    let capturedBody: unknown;
    server.use(
      http.post(`${BASE_URL}/api/v1/auth/login`, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json(mockResponse);
      }),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const loginBody = { username: 'admin', password: 'secret' };
    const data = await client.post('/api/v1/auth/login', { body: loginBody });

    expect(capturedBody).toEqual(loginBody);
    expect(data).toEqual(mockResponse);
  });

  test('path params are substituted in URL', async () => {
    const mockSource = { name: 'my-source', display_name: 'My Source' };
    server.use(
      http.get(`${BASE_URL}/api/v1/sources/my-source`, () =>
        HttpResponse.json(mockSource),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const data = await client.get('/api/v1/sources/{name}', {
      pathParams: { name: 'my-source' },
    });

    expect(data).toEqual(mockSource);
  });

  // A destination name may hold '#', '?', '%' or a space, and a raw one sends
  // the request to a different resource: 'ops#1' would delete 'ops'.
  test.each([
    ['a fragment marker', 'ops#1', '/api/v1/alerts/destinations/ops%231'],
    ['a query marker', 'a?b=c', '/api/v1/alerts/destinations/a%3Fb%3Dc'],
    ['a percent sign', '100%', '/api/v1/alerts/destinations/100%25'],
    ['a space', 'on call', '/api/v1/alerts/destinations/on%20call'],
    ['unicode', 'café', '/api/v1/alerts/destinations/caf%C3%A9'],
    ['a plain name', 'ops-1', '/api/v1/alerts/destinations/ops-1'],
    [
      'a slash and dot segments',
      'a/../../destinations/ops',
      '/api/v1/alerts/destinations/a%2F..%2F..%2Fdestinations%2Fops',
    ],
  ])(
    'a path param with %s reaches the resource it names',
    async (_case, name, path) => {
      let requested = '';
      const client = createApiClient({
        baseUrl: BASE_URL,
        fetch: async (input) => {
          requested = String(input);
          return new Response(null, { status: 204 });
        },
      });

      await client.delete('/api/v1/alerts/destinations/{name}', {
        pathParams: { name },
      });

      expect(requested).toBe(`${BASE_URL}${path}`);
    },
  );

  test('a path-typed param keeps its slashes and encodes each segment', async () => {
    let requested = '';
    const client = createApiClient({
      baseUrl: BASE_URL,
      fetch: async (input) => {
        requested = String(input);
        return new Response(null, { status: 204 });
      },
    });

    await client.get('/api/v1/schemas/definitions/{schema_path}/export', {
      pathParams: { schema_path: 'aws/cloud trail#x' },
    });

    expect(requested).toBe(
      `${BASE_URL}/api/v1/schemas/definitions/aws/cloud%20trail%23x/export`,
    );
  });

  // URL parsing resolves '..' even as %2E%2E, so such a value never leaves the client.
  test.each([
    [
      'a bare dot-dot name',
      '/api/v1/alerts/destinations/{name}',
      { name: '..' },
    ],
    ['a dot name', '/api/v1/alerts/destinations/{name}', { name: '.' }],
    [
      'a path-typed value that climbs',
      '/api/v1/schemas/definitions/{schema_path}',
      { schema_path: 'aws/../../../sources/main' },
    ],
  ] as const)(
    'refuses %s before any request',
    async (_case, path, pathParams) => {
      let sent = false;
      const client = createApiClient({
        baseUrl: BASE_URL,
        fetch: async () => {
          sent = true;
          return new Response(null, { status: 204 });
        },
      });

      await expect(
        client.delete(path, { pathParams } as never),
      ).rejects.toThrow('cannot name a resource');
      expect(sent).toBe(false);
    },
  );

  test.each([
    ['a read that gets no headers', 'get', 'headers', '0.3'],
    ['a read whose body stalls', 'get', 'body', '0.3'],
    ['a write that gets no headers', 'delete', 'headers', '0.5'],
    ['a write whose body stalls', 'post', 'body', '0.5'],
  ] as const)(
    '%s fails with the reason once its deadline passes',
    async (_case, method, stall, seconds) => {
      const client = createApiClient({
        baseUrl: BASE_URL,
        fetch: silentEngine(stall),
      });
      const path =
        method === 'post'
          ? '/api/v1/sources/{name}/build'
          : '/api/v1/sources/{name}';
      const call = (
        client[method] as (p: string, o: unknown) => Promise<unknown>
      )(path, { pathParams: { name: 'source' } });

      await expect(call).rejects.toThrow(
        `The engine did not answer in ${seconds} s`,
      );
      await expect(call).rejects.toBeInstanceOf(ApiTimeoutError);
    },
  );

  const never = () => new Promise<never>(() => {});

  test.each([
    { stalled: 'load', hooks: { getAuthHeaders: never } },
    { stalled: 'renewal', hooks: { onUnauthorized: never } },
  ])(
    'a session $stalled that never settles still meets the deadline',
    async ({ hooks }) => {
      const client = createApiClient({
        baseUrl: BASE_URL,
        fetch: async () => new Response(null, { status: 401 }),
        ...hooks,
      });

      await expect(
        client.get('/api/v1/sources/{name}', {
          pathParams: { name: 'source' },
        }),
      ).rejects.toBeInstanceOf(ApiTimeoutError);
    },
  );

  test('a caller that cancels gets its own abort, not a timeout', async () => {
    const client = createApiClient({
      baseUrl: BASE_URL,
      fetch: silentEngine('headers'),
    });
    const controller = new AbortController();
    const call = client.get('/api/v1/sources/{name}', {
      pathParams: { name: 'source' },
      signal: controller.signal,
    });
    controller.abort();

    await expect(call).rejects.not.toBeInstanceOf(ApiTimeoutError);
  });

  test('query params are appended to URL', async () => {
    const mockList = { items: [], total: 0 };
    let capturedUrl = '';
    server.use(
      http.get(`${BASE_URL}/api/v1/sources`, ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json(mockList);
      }),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    await client.request('/api/v1/sources', 'get', {
      queryParams: { search: 'foo', enabled: true, order_by: 'name desc' },
    });

    expect(capturedUrl).toContain('search=foo');
    expect(capturedUrl).toContain('enabled=true');
    expect(capturedUrl).toContain('order_by=name+desc');
  });

  test('array query params are repeated for the same key', async () => {
    const mockList = { items: [], total: 0 };
    let capturedUrl = '';
    server.use(
      http.get(`${BASE_URL}/api/v1/sources`, ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json(mockList);
      }),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    await client.request('/api/v1/sources', 'get', {
      queryParams: {
        searchable_columns: ['name', 'type', 'comment'],
      } as Record<string, unknown>,
    });

    const url = new URL(capturedUrl);
    expect(url.searchParams.getAll('searchable_columns')).toEqual([
      'name',
      'type',
      'comment',
    ]);
  });

  test('getAuthHeaders are merged into request', async () => {
    const getAuthHeaders = vi.fn().mockResolvedValue({
      Authorization: 'Bearer token123',
    });
    let capturedHeaders: Headers | undefined;
    server.use(
      http.get(`${BASE_URL}/api/v1/auth/me`, ({ request }) => {
        capturedHeaders = request.headers;
        return HttpResponse.json({});
      }),
    );

    const client = createApiClient({
      baseUrl: BASE_URL,
      getAuthHeaders,
    });
    await client.get('/api/v1/auth/me');

    expect(getAuthHeaders).toHaveBeenCalled();
    expect(capturedHeaders?.get('Authorization')).toBe('Bearer token123');
    expect(capturedHeaders?.get('Content-Type')).toBeNull();
  });

  test('custom fetch is used when provided', async () => {
    const customFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ version: '1.0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = createApiClient({
      baseUrl: BASE_URL,
      fetch: customFetch,
    });
    const data = await client.get('/api/v1/system/version');

    expect(customFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/system/version'),
      expect.any(Object),
    );
    expect(data).toEqual({ version: '1.0' });
  });

  test('delete returns undefined for 204 No Content (empty body)', async () => {
    server.use(
      http.delete(
        `${BASE_URL}/api/v1/sources/my-source`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const data = await client.delete('/api/v1/sources/{name}', {
      pathParams: { name: 'my-source' },
    });

    expect(data).toBeUndefined();
  });

  const PR = 'https://github.com/acme/deploy/pull/7';
  test.each<{
    answer: string;
    body: object | null;
    headers: Record<string, string>;
    read: object | undefined;
  }>([
    {
      answer: 'a body',
      body: { name: 'a' },
      headers: { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR },
      read: { name: 'a', review_required: true, pr_url: PR },
    },
    {
      answer: 'a 204 with no address',
      body: null,
      headers: { 'X-DFE-Review-Required': 'true' },
      read: { review_required: true, pr_url: null },
    },
    {
      answer: 'a write that landed',
      body: { name: 'a' },
      headers: {},
      read: { name: 'a' },
    },
    { answer: 'a 204 that landed', body: null, headers: {}, read: undefined },
  ])(
    'writeReviewable reads the review headers of $answer',
    async ({ body, headers, read }) => {
      server.use(
        http.put(`${BASE_URL}/api/v1/rules/a`, () =>
          body === null
            ? new HttpResponse(null, { status: 204, headers })
            : HttpResponse.json(body, { headers }),
        ),
      );

      const client = createApiClient({ baseUrl: BASE_URL });
      const data = await client.writeReviewable('/api/v1/rules/{name}', 'put', {
        pathParams: { name: 'a' },
        body: { severity: 'high', estimate_cost: false },
      });

      expect(data).toEqual(read);
    },
  );

  test('throws ApiError on non-ok response', async () => {
    server.use(
      http.get(`${BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(
          { title: 'Unauthorized', status: 401, detail: 'Token expired' },
          { status: 401 },
        ),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });

    await expect(client.get('/api/v1/auth/me')).rejects.toThrow(ApiError);
    await expect(client.get('/api/v1/auth/me')).rejects.toMatchObject({
      status: 401,
      statusText: 'Unauthorized',
      detail: { title: 'Unauthorized', status: 401, detail: 'Token expired' },
    });
  });

  test('calls onUnauthorized when response is 401', async () => {
    const onUnauthorized = vi.fn();
    server.use(
      http.get(`${BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(
          { title: 'Unauthorized', status: 401 },
          { status: 401 },
        ),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL, onUnauthorized });

    await expect(client.get('/api/v1/auth/me')).rejects.toThrow(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  test('does not call onUnauthorized when refresh returns 401', async () => {
    const onUnauthorized = vi.fn();
    server.use(
      http.post(`${BASE_URL}/api/v1/auth/refresh`, () =>
        HttpResponse.json(
          { title: 'Unauthorized', status: 401 },
          { status: 401 },
        ),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL, onUnauthorized });

    await expect(client.post('/api/v1/auth/refresh')).rejects.toThrow(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  test('sends a refusal for an issued password to the change handler', async () => {
    const onPasswordChangeRequired = vi.fn();
    server.use(
      http.get(`${BASE_URL}/api/v1/sources`, () =>
        HttpResponse.json(
          {
            title: 'Error',
            code: 'password_change_required',
            detail: 'Change it first',
          },
          { status: 403 },
        ),
      ),
    );

    const client = createApiClient({
      baseUrl: BASE_URL,
      onPasswordChangeRequired,
    });

    await expect(client.get('/api/v1/sources')).rejects.toThrow(ApiError);
    expect(onPasswordChangeRequired).toHaveBeenCalledTimes(1);
  });

  test('leaves every other 403 to the caller', async () => {
    const onPasswordChangeRequired = vi.fn();
    server.use(
      http.get(`${BASE_URL}/api/v1/sources`, () =>
        HttpResponse.json(
          { title: 'Error', code: 'forbidden', detail: 'No role for that' },
          { status: 403 },
        ),
      ),
    );

    const client = createApiClient({
      baseUrl: BASE_URL,
      onPasswordChangeRequired,
    });

    await expect(client.get('/api/v1/sources')).rejects.toThrow(ApiError);
    expect(onPasswordChangeRequired).not.toHaveBeenCalled();
  });

  test('ApiError message prefers detail from a problem', async () => {
    server.use(
      http.get(`${BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(
          { title: 'Error', status: 500, detail: 'Custom error message' },
          { status: 500 },
        ),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });

    try {
      await client.get('/api/v1/auth/me');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).message).toBe('Custom error message');
    }
  });
});

describe('getApiErrorResponseBody', () => {
  test('returns ErrorResponse from ApiError.detail', () => {
    const error = new ApiError(422, 'Unprocessable Entity', {
      title: 'Error',
      code: 'validation_error',
      detail: '1 validation error(s)',
      errors: [
        {
          field: '',
          detail:
            "Value error, current version '1.0.0' must define at least one column",
          code: 'value_error',
        },
      ],
    });

    expect(getApiErrorResponseBody(error)).toEqual({
      title: 'Error',
      code: 'validation_error',
      detail: '1 validation error(s)',
      errors: [
        {
          field: '',
          detail:
            "Value error, current version '1.0.0' must define at least one column",
          code: 'value_error',
        },
      ],
    });
  });

  test('returns null for non-ApiError', () => {
    expect(getApiErrorResponseBody(new Error('nope'))).toBeNull();
  });
});

describe('getErrorMessage', () => {
  test('returns string when detail is string', () => {
    expect(getErrorMessage('Something went wrong')).toBe(
      'Something went wrong',
    );
  });

  test('returns the detail of a problem', () => {
    expect(
      getErrorMessage({ title: 'Unprocessable', detail: 'Validation failed' }),
    ).toBe('Validation failed');
  });

  test('falls back to the title of a problem with no detail', () => {
    expect(getErrorMessage({ title: 'Unprocessable' })).toBe('Unprocessable');
  });

  test('returns String(detail) for other types', () => {
    expect(getErrorMessage(null)).toBe('null');
    expect(getErrorMessage(undefined)).toBe('undefined');
    expect(getErrorMessage(404)).toBe('404');
  });

  test('returns String(detail) when detail is not a string', () => {
    expect(getErrorMessage({ detail: 123 })).toBe('[object Object]');
  });
});

const SCALING_PATH = '/api/v1/apps/{service}/{instance}/scaling' as const;
const SCALING_URL = `${BASE_URL}/api/v1/apps/dfe-receiver/default/scaling`;

/** An ApiError as the client would raise it, without a round trip. */
const apiError = (status: number, detail: unknown) =>
  new ApiError(status, 'Conflict', detail);

describe('If-Match on a guarded write', () => {
  test('sends the revision the caller holds', async () => {
    let capturedHeaders: Headers | undefined;
    server.use(
      http.put(SCALING_URL, ({ request }) => {
        capturedHeaders = request.headers;
        return HttpResponse.json({ changed: true });
      }),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    await client.put(SCALING_PATH, {
      pathParams: { service: 'dfe-receiver', instance: 'default' },
      headerParams: { 'If-Match': 'abc1234' },
      body: { min_replicas: 2 },
    });

    expect(capturedHeaders?.get('If-Match')).toBe('abc1234');
  });

  // A deploy repo with no commits yet has no revision to be stale against, so
  // the write has to go unguarded rather than carry a header matching nothing.
  test('omits the header when there is no revision yet', async () => {
    let capturedHeaders: Headers | undefined;
    server.use(
      http.put(SCALING_URL, ({ request }) => {
        capturedHeaders = request.headers;
        return HttpResponse.json({ changed: true });
      }),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    await client.put(SCALING_PATH, {
      pathParams: { service: 'dfe-receiver', instance: 'default' },
      headerParams: { 'If-Match': null },
      body: { min_replicas: 2 },
    });

    expect(capturedHeaders?.has('If-Match')).toBe(false);
  });

  test('a non-JSON refusal still arrives as an ApiError with its status', async () => {
    server.use(
      http.put(
        SCALING_URL,
        () =>
          new HttpResponse('<html>Precondition Failed</html>', { status: 412 }),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const write = client.put(SCALING_PATH, {
      pathParams: { service: 'dfe-receiver', instance: 'default' },
      body: { min_replicas: 2 },
    });

    await expect(write).rejects.toThrow(ApiError);
    await expect(write).rejects.toMatchObject({ status: 412 });
  });
});

describe('getWithEtag', () => {
  const RULES_URL = `${BASE_URL}/api/v1/ingest/rules`;
  const page = { items: [], next_page_token: null, total_size: 0 };

  test('returns the body and the ETag a guarded write sends back', async () => {
    server.use(
      http.get(RULES_URL, () =>
        HttpResponse.json(page, { headers: { ETag: '"order-7"' } }),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const result = await client.getWithEtag('/api/v1/ingest/rules');

    expect(result).toEqual({ data: page, etag: '"order-7"' });
  });

  test('reports no ETag as null rather than inventing one', async () => {
    server.use(http.get(RULES_URL, () => HttpResponse.json(page)));

    const client = createApiClient({ baseUrl: BASE_URL });
    const result = await client.getWithEtag('/api/v1/ingest/rules');

    expect(result.etag).toBeNull();
  });

  test('a refused read still raises the ApiError', async () => {
    server.use(
      http.get(RULES_URL, () =>
        HttpResponse.json(
          { title: 'Error', code: 'not_configured', detail: 'no deploy repo' },
          { status: 503 },
        ),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });

    await expect(
      client.getWithEtag('/api/v1/ingest/rules'),
    ).rejects.toMatchObject({ status: 503, message: 'no deploy repo' });
  });

  test.each<[Record<string, string>, number | undefined]>([
    [{ 'Retry-After': '30' }, 30],
    [{}, undefined],
    [{ 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' }, undefined],
  ])('a refusal with %o says to wait %s seconds', async (headers, wait) => {
    server.use(
      http.get(RULES_URL, () =>
        HttpResponse.json({ title: 'Error' }, { status: 503, headers }),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });

    await expect(
      client.getWithEtag('/api/v1/ingest/rules'),
    ).rejects.toMatchObject({ retryAfter: wait });
  });
});

describe('getApiWriteConflict', () => {
  test('reads the revision to retry against', () => {
    const conflict = getApiWriteConflict(
      apiError(409, {
        title: 'Error',
        code: 'conflict',
        detail: 'base revision is stale',
        current: 'aaaaaaa1111',
        head: 'bbbbbbb2222',
      }),
    );

    expect(conflict).toEqual({
      message: 'base revision is stale',
      head: 'bbbbbbb2222',
      current: 'aaaaaaa1111',
    });
  });

  // The app surface answers 409 for refusals a re-read will never fix, so the
  // status on its own must not light up the reload affordance.
  test('ignores the other 409s the app surface raises', () => {
    for (const code of [
      'review_required',
      'single_instance_app',
      'scaling_unsupported',
    ]) {
      expect(
        getApiWriteConflict(
          apiError(409, { title: 'Error', code, detail: 'refused' }),
        ),
      ).toBeNull();
    }
  });

  // A duplicate source name is `conflict` too, but no revision recovers it.
  test('ignores a conflict that carries no head', () => {
    expect(
      getApiWriteConflict(
        apiError(409, {
          title: 'Error',
          code: 'conflict',
          detail: 'name already exists',
        }),
      ),
    ).toBeNull();
  });

  // The If-Match pre-check answers 412 stale_etag, which is the stale answer a
  // console that sends its revision actually gets.
  test('reads a stale_etag as a conflict, carrying the head', () => {
    expect(
      getApiWriteConflict(
        apiError(412, {
          title: 'Error',
          code: 'stale_etag',
          detail: 'the deploy repo has moved on since this was read',
          head: 'bbbbbbb2222',
        }),
      ),
    ).toEqual({
      message: 'the deploy repo has moved on since this was read',
      head: 'bbbbbbb2222',
    });
  });

  test.each([
    ['a stale_etag with no head', 412, 'stale_etag', undefined],
    ['a 412 with another code', 412, 'invalid_value', 'bbbbbbb2222'],
    ['a 409 with another code', 409, 'chart_derived', 'bbbbbbb2222'],
  ])('ignores %s', (_what, status, code, head) => {
    expect(
      getApiWriteConflict(
        apiError(status, { title: 'Error', code, detail: 'refused', head }),
      ),
    ).toBeNull();
  });

  test('ignores anything that is not an ApiError', () => {
    expect(getApiWriteConflict(new Error('offline'))).toBeNull();
    expect(getApiWriteConflict(null)).toBeNull();
  });
});

const ORGS_URL = `${BASE_URL}/api/v1/orgs`;
const newOrg = { name: 'acme', display_name: 'Acme' };

describe('a 2xx that is not JSON', () => {
  // The proxy bounces an engine call on the UI host to the login page, and a
  // 200 carrying that page used to read as a write the engine had accepted.
  test('the login page is a failure, not a write that worked', async () => {
    server.use(http.post(ORGS_URL, () => HttpResponse.html('<html>Sign in')));

    const client = createApiClient({ baseUrl: BASE_URL });
    const write = client.post('/api/v1/orgs', { body: newOrg });

    await expect(write).rejects.toThrow(ApiError);
    await expect(write).rejects.toThrow(/with a web page, not data/);
  });

  // The browser follows the proxy's 307 itself and reports it on the response
  // it hands back, which is the only place the client can see it.
  test.each([
    { status: 200, answer: () => HttpResponse.json({ ok: true }) },
    { status: 204, answer: () => new HttpResponse(null, { status: 204 }) },
  ])(
    'a followed redirect answering $status is a failure',
    async ({ answer }) => {
      const followedToLogin = vi.fn().mockResolvedValue(
        Object.defineProperties(answer() as unknown as Response, {
          redirected: { value: true },
          url: { value: `${BASE_URL}/login` },
        }),
      );

      const client = createApiClient({
        baseUrl: BASE_URL,
        fetch: followedToLogin,
      });
      const write = client.post('/api/v1/orgs', { body: newOrg });

      await expect(write).rejects.toThrow(ApiError);
      await expect(write).rejects.toThrow(/never reached the engine/);
    },
  );

  // A 200 with nothing in it is an honest empty answer, unlike a 200 with a page
  // in it, so it must keep resolving.
  test('an empty body still resolves', async () => {
    server.use(
      http.delete(
        `${BASE_URL}/api/v1/sources/my-source`,
        () => new HttpResponse(null, { status: 200 }),
      ),
    );

    const client = createApiClient({ baseUrl: BASE_URL });
    const data = await client.delete('/api/v1/sources/{name}', {
      pathParams: { name: 'my-source' },
    });

    expect(data).toBeUndefined();
  });
});

describe('a refusal that is not JSON', () => {
  const nextPage =
    '<!DOCTYPE html><html><body>404: This page could not be found.</body></html>';

  // The UI host answers an unrouted /api path with its own 404 page, and the
  // page must never become the message the user reads.
  test.each([
    {
      name: 'an HTML page is a short message naming the status',
      response: () =>
        HttpResponse.html(nextPage, { status: 404, statusText: 'Not Found' }),
      status: 404,
      message: 'The server answered 404 with a web page, not data.',
    },
    {
      name: 'the media type is matched whatever its case',
      response: () =>
        new HttpResponse(nextPage, {
          status: 503,
          headers: { 'Content-Type': 'Text/HTML; charset=utf-8' },
        }),
      status: 503,
      message: 'The server answered 503 with a web page, not data.',
    },
    {
      name: 'an empty 412 carries its status and status text',
      response: () =>
        new HttpResponse(null, {
          status: 412,
          statusText: 'Precondition Failed',
        }),
      status: 412,
      message: 'Precondition Failed',
    },
    {
      name: 'an empty HTML body is empty, not a page',
      response: () =>
        new HttpResponse('', {
          status: 412,
          statusText: 'Precondition Failed',
          headers: { 'Content-Type': 'text/html' },
        }),
      status: 412,
      message: 'Precondition Failed',
    },
    {
      name: 'a plain-text 502 keeps its text',
      response: () =>
        new HttpResponse('upstream down', {
          status: 502,
          headers: { 'Content-Type': 'text/plain' },
        }),
      status: 502,
      message: 'upstream down',
    },
    {
      name: 'a problem+json body keeps its detail',
      response: () =>
        HttpResponse.json(
          { title: 'Error', code: 'bad_request', detail: 'name is required' },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      status: 400,
      message: 'name is required',
    },
  ])('$name', async ({ response, status, message }) => {
    server.use(http.get(`${BASE_URL}/api/v1/usage/overview`, response));

    const client = createApiClient({ baseUrl: BASE_URL });
    const error: unknown = await client.get('/api/v1/usage/overview').then(
      () => undefined,
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status });
    const text = (error as ApiError).message;
    expect(text).not.toContain('<');
    expect(text).toBe(message);
  });
});

describe('getApiErrorFieldMessages', () => {
  test("lists what is wrong with a rule's SQL, without the summary again", () => {
    const lines = getApiErrorFieldMessages(
      apiError(422, {
        title: 'Error',
        code: 'invalid_sql',
        detail: 'The SQL is not valid',
        sql_errors: [
          { message: 'The SQL is not valid' },
          { message: 'Unknown column usr' },
        ],
      }),
    );

    expect(lines).toEqual(['Unknown column usr']);
  });

  test('names the field each line belongs to', () => {
    const lines = getApiErrorFieldMessages(
      apiError(422, {
        title: 'Error',
        code: 'validation_error',
        detail: '2 validation error(s)',
        errors: [
          { field: 'name', detail: 'Name is required', code: 'value_error' },
          { field: '', detail: 'At least one column is required' },
        ],
      }),
    );

    expect(lines).toEqual([
      'name: Name is required',
      'At least one column is required',
    ]);
  });

  test('returns nothing when the engine sent no field detail', () => {
    expect(
      getApiErrorFieldMessages(
        apiError(409, {
          title: 'Error',
          code: 'conflict',
          detail: 'already exists',
        }),
      ),
    ).toEqual([]);
    expect(getApiErrorFieldMessages(new Error('offline'))).toEqual([]);
  });
});

describe('getApiErrorFields', () => {
  test('groups the messages under each field, split into a form name', () => {
    const fields = getApiErrorFields(
      apiError(422, {
        title: 'Error',
        code: 'validation_error',
        detail: '3 validation error(s)',
        errors: [
          {
            field: 'groups.api_token_env',
            detail: 'OKTA_TOKEN is not set in the engine',
            code: 'env_var_not_set',
          },
          { field: 'client_id', detail: 'Client ID is required' },
          { field: 'client_id', detail: 'Client ID is too long' },
          { field: '', detail: 'At least one column is required' },
        ],
      }),
    );

    expect(fields).toEqual([
      {
        name: ['groups', 'api_token_env'],
        errors: ['OKTA_TOKEN is not set in the engine'],
      },
      {
        name: ['client_id'],
        errors: ['Client ID is required', 'Client ID is too long'],
      },
    ]);
  });

  test('returns nothing when the engine named no field', () => {
    expect(
      getApiErrorFields(
        apiError(409, {
          title: 'Error',
          code: 'conflict',
          detail: 'already exists',
        }),
      ),
    ).toEqual([]);
    expect(getApiErrorFields(new Error('offline'))).toEqual([]);
  });
});

test.each([
  {
    failure: 'a timeout',
    error: new ApiTimeoutError(30_000),
    message: 'The engine did not answer in 30 s',
  },
  {
    failure: 'a problem with only a title',
    error: new ApiError(422, 'Unprocessable Content', {
      title: 'Unprocessable Content',
      detail: '',
    }),
    message: 'Unprocessable Content',
  },
  {
    failure: 'something that is no Error',
    error: 'x',
    message: 'An unexpected error occurred',
  },
])('getApiErrorSummary names $failure', ({ error, message }) => {
  expect(getApiErrorSummary(error).message).toBe(message);
});
