import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { useFetchSystemDefaults } from '.';
import { TSystemDefaults } from './types';
import { server } from './useFetchSystemDefaults.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

const expectedDefaults: TSystemDefaults = {
  default_ttl_days: 90,
  default_engine: 'MergeTree',
  default_header_type: 'common-header/timeseries',
  default_header_version: '1.0.1',
};

describe('.useFetchSystemDefaults', () => {
  test('reads the defaults, and reads a changed one again', async () => {
    const { result } = renderHook(() => useFetchSystemDefaults(), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toEqual(expectedDefaults));

    server.use(
      http.get(API_CONFIG_MOCKS.system.defaults.mockedUrl, () =>
        HttpResponse.json({
          ttl_days: { effective: 30 },
          engine: { effective: 'MergeTree' },
          common_header_type: { effective: 'common-header/timeseries' },
          common_header_version: { effective: '1.0.1' },
        }),
      ),
    );
    await act(() => result.current.refetch());

    await waitFor(() => expect(result.current.data?.default_ttl_days).toBe(30));
  });

  test('returns the error, and no fallback defaults', async () => {
    server.use(API_CONFIG_MOCKS.system.defaults.get.error());
    const { result } = renderHook(() => useFetchSystemDefaults(), {
      wrapper,
    });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.data).toBeUndefined();
  });
});
