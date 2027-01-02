import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, waitFor } from '@testing-library/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { useDeploySource } from '.';
import { SourceDeployRequest, TSourceDeployResponse } from './types';
import { server } from './useDeploySource.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useDeploySource', () => {
  const requestBody: SourceDeployRequest = {
    name: 'source',
    version: 'string',
  };
  describe('onSuccess', () => {
    test('should call onSuccess', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () =>
          useDeploySource({
            onSuccess,
            onError,
          }),
        { wrapper },
      );

      result.current.mutate(requestBody);

      const expectedResponse: TSourceDeployResponse = {
        review_required: false,
        source_name: 'string',
        version: 'string',
        dry_run: false,
        applied: true,
        create_table: 'string',
        statements_applied: 0,
      };

      await waitFor(() => {
        expect(result.current).toEqual({
          isPending: false,
          error: null,
          mutate: expect.any(Function),
          reset: expect.any(Function),
        });
      });

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalledWith(expectedResponse);
      });

      await waitFor(() => {
        expect(onError).not.toHaveBeenCalled();
      });
    });
  });

  describe('onError', () => {
    beforeEach(() => {
      server.use(API_CONFIG_MOCKS.sources.deploy.post.error());
    });
    test('should call onError', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const query = buildTestWrapper().withReactQuery();
      const read = QUERY_KEYS.sources.source(requestBody);

      const { result } = renderHook(
        () => useDeploySource({ onSuccess, onError }),
        { wrapper: query.wrapper },
      );
      query.queryClient?.setQueryData(read, {});

      result.current.mutate(requestBody);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(onSuccess).not.toHaveBeenCalled();
      });
      expect(query.queryClient?.getQueryState(read)?.isInvalidated).toBe(true);
    });
  });
});
