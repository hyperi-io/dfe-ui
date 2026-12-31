import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { useFetchHuntDetail } from '.';
import { THuntDetailResponse } from './types';
import { server } from './useFetchHuntDetail.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useFetchHuntDetail', () => {
  describe('name is provided', () => {
    test('should return hunt detail', async () => {
      const { result } = renderHook(
        () =>
          useFetchHuntDetail({
            name: 'name',
          }),
        { wrapper },
      );

      const response: THuntDetailResponse = {
        display_name: 'string',
        name: 'string',
        cron: 'string',
        log_buffer: 0,
        global_target_table_name: 'string',
        global_source_table_name: 'string',
        customers: ['string'],
        rules: [
          {
            rule_name: 'string',
            fault: '',
            target_table_name: 'string',
            source: 'string',
            initial_checkpoint_lookback_minutes: 0,
          },
        ],
        customer_tenant_ids: {
          string: ['string'],
        },
        checkpoint_timestamp_field: 'string',
        scheduling_mode: 'string',
        min_interval_seconds: 0,
        enabled: true,
        auto_disabled_reason: '',
        error: '',
      };

      await waitFor(() => {
        expect(result.current).toEqual({
          data: response,
          isLoading: false,
          error: null,
          refetch: expect.any(Function),
        });
      });
    });
  });

  describe('name is not provided', () => {
    test('should not fetch and should not return data', async () => {
      const { result } = renderHook(
        () => useFetchHuntDetail({ name: undefined }),
        { wrapper },
      );

      await waitFor(() => {
        expect(result.current).toEqual({
          data: undefined,
          isLoading: false,
          error: null,
          refetch: expect.any(Function),
        });
      });
    });

    test('should not fetch when name is null', async () => {
      const { result } = renderHook(() => useFetchHuntDetail({ name: null }), {
        wrapper,
      });

      await waitFor(() => {
        expect(result.current).toEqual({
          data: undefined,
          isLoading: false,
          error: null,
          refetch: expect.any(Function),
        });
      });
    });
  });
});
