import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { useFetchRuleDetail } from '.';
import { TRuleDetail } from './types';
import { server } from './useFetchRuleDetail.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useFetchRuleDetail', () => {
  describe('name is provided', () => {
    test('should return data', async () => {
      const { result } = renderHook(
        () =>
          useFetchRuleDetail({
            name: 'name',
          }),
        { wrapper },
      );

      const response: TRuleDetail = {
        display_name: 'string',
        name: 'string',
        severity: 'string',
        description: 'string',
        where_clause: 'string',
        cel_filter: 'string',
        created_at: 'string',
        original_sql: 'string',
        associated_hunt_count: 0,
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
});
