import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { useFetchRuleExecutions } from '.';
import { TRuleExecutions } from './types';
import { server } from './useFetchRuleExecutions.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useFetchRuleExecutions', () => {
  describe('name is provided', () => {
    test('should return data', async () => {
      const { result } = renderHook(
        () =>
          useFetchRuleExecutions({
            name: 'name',
          }),
        { wrapper },
      );

      const response: TRuleExecutions = {
        items: [
          {
            execution_id: 'string',
            hunt_name: 'string',
            fire: 0,
            status: 'string',
            rows_returned: 0,
            error: 'string',
            execution_time_ms: 0,
            cost_window_minutes: 0,
            cost_estimate: {
              estimated_rows: 0,
              rows_in_window: 0,
              projected_per_day: 0,
              match_ratio: 0,
              band: 'unmeasured',
              window_minutes: 0,
              duration_ms: 0,
              warnings: ['string'],
            },
          },
        ],
      };

      await waitFor(() => {
        expect(result.current).toEqual({
          data: response,
          isLoading: false,
          error: null,
        });
      });
    });
  });
});
