import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { useFetchSetupStatus } from '.';
import { TFetchSetupStatusResponse } from './types';
import { server } from './useFetchSetupStatus.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useFetchSetupStatus', () => {
  test('should return data', async () => {
    const { result } = renderHook(() => useFetchSetupStatus(), { wrapper });

    const response: TFetchSetupStatusResponse = {
      initial_setup: {
        complete: false,
        current_step: null,
        steps: [],
        pending_steps: [],
        completed_steps: [],
        step_details: [],
      },
      oidc_providers: [],
      organisations: [],
      default_credentials: false,
      deploy_kind: 'local',
      credential_fetch_command: '',
      default_engine: 'MergeTree',
      default_ttl_days: 90,
      admin_username: 'admin',
      admin_retired: false,
      retire_admin_available: false,
    };

    await waitFor(() => {
      expect(result.current).toEqual({
        data: response,
        isLoading: false,
        isFetching: false,
        error: null,
        refetch: expect.any(Function),
      });
    });
  });

  test('keeps the error of a first read while it is tried again', async () => {
    let asks = 0;
    server.use(
      http.get('*/api/v1/auth/setup-status', async () => {
        asks += 1;
        await delay(20);
        return HttpResponse.json({ title: 'Down' }, { status: 400 });
      }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const seen: boolean[] = [];
    const { result } = renderHook(
      () => {
        const status = useFetchSetupStatus();
        if (status.isFetching && asks > 0) seen.push(!!status.error);
        return status;
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(result.current.error).toBeTruthy());

    seen.length = 0;
    await act(async () => {
      await result.current.refetch();
    });

    expect(asks).toBe(2);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain(false);
  });

  const renderFresh = (queryEnabled = true) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(QUERY_KEYS.auth.setupStatus(), {
      admin_username: 'cached',
    });
    return renderHook(
      () => useFetchSetupStatus({ fresh: true, queryEnabled }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
  };

  test('a fresh read that fails gives no answer cached in the same millisecond', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    server.use(
      http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, () =>
        HttpResponse.json({ message: 'unavailable' }, { status: 503 }),
      ),
    );

    const { result } = renderFresh();

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.data).toBeUndefined();
    vi.restoreAllMocks();
  });

  test('a fresh read that is switched off is not loading and gives nothing', () => {
    const { result } = renderFresh(false);

    expect(result.current.isLoading).toBe(false);
    expect(result.current.data).toBeUndefined();
  });

  test('a fresh read sends its own request while an earlier one is open', async () => {
    let requests = 0;
    server.use(
      http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, async () => {
        requests += 1;
        await delay('infinite');
      }),
    );
    const client = new QueryClient();
    renderHook(
      () => [useFetchSetupStatus(), useFetchSetupStatus({ fresh: true })],
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );

    await waitFor(() => expect(requests).toBe(2));
  });
});
