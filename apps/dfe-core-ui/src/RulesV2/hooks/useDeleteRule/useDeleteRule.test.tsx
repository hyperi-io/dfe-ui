import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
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
import { useDeleteRule } from '.';
import { server } from './useDeleteRule.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useDeleteRule', () => {
  describe('onSuccess', () => {
    test('should call onSuccess', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () => useDeleteRule({ onSuccess, onError }),
        { wrapper },
      );

      result.current.mutate('name');

      await waitFor(() => {
        expect(result.current).toEqual({
          isPending: false,
          error: null,
          mutate: expect.any(Function),
          reset: expect.any(Function),
        });
      });

      await waitFor(() => {
        expect(onSuccess).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(onError).not.toHaveBeenCalled();
      });
    });
  });

  test('keeps the rule listed while its delete waits for review', async () => {
    server.use(
      http.delete(
        API_CONFIG_MOCKS.rulesV2.rule.mockedUrl.replace('{name}', 'name'),
        () =>
          new HttpResponse(null, {
            status: 204,
            headers: { 'X-DFE-Review-Required': 'true' },
          }),
      ),
    );
    const onSuccess = vi.fn();
    const testWrapper = buildTestWrapper().withReactQuery();
    const { result } = renderHook(() => useDeleteRule({ onSuccess }), {
      wrapper: testWrapper.wrapper,
    });
    const listed = { pages: [{ items: [{ name: 'name' }] }], pageParams: [] };
    testWrapper.queryClient?.setQueryData(QUERY_KEYS.rulesV2.default(), listed);

    result.current.mutate('name');

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(
      testWrapper.queryClient?.getQueryData(QUERY_KEYS.rulesV2.default()),
    ).toEqual(listed);
  });

  describe('onError', () => {
    beforeEach(() => {
      server.use(API_CONFIG_MOCKS.rulesV2.rule.delete.error());
    });
    test('should call onError', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () => useDeleteRule({ onSuccess, onError }),
        { wrapper },
      );

      result.current.mutate('name');

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(onSuccess).not.toHaveBeenCalled();
      });
    });
  });
});
