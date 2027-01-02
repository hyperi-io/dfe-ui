import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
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
import { useRemoveGroupMember } from '.';
import { TRemoveGroupMemberResponse } from './types';
import { server } from './useRemoveGroupMember.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useRemoveGroupMember', () => {
  const username = 'string';
  describe('onSuccess', () => {
    test('should call onSuccess', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () =>
          useRemoveGroupMember({
            group_name: 'group_name',
            onSuccess,
            onError,
          }),
        { wrapper },
      );

      result.current.mutate(username);

      const expectedResponse: TRemoveGroupMemberResponse = {
        name: 'group_name',
        description: 'string',
        roles: ['string'],
        members: ['string'],
        scope: 'string',
        source_id: 'string',
        source_provider: 'string',
        ch_tier: 'string',
        org_ids: ['string'],
      };

      await waitFor(() => {
        expect(result.current).toEqual({
          isPending: false,
          error: null,
          mutate: expect.any(Function),
          data: expectedResponse,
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
      server.use(API_CONFIG_MOCKS.groups.groupMember.delete.error());
    });
    test('should call onError', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () =>
          useRemoveGroupMember({
            group_name: 'group_name',
            onSuccess,
            onError,
          }),
        { wrapper },
      );

      result.current.mutate(username);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(onSuccess).not.toHaveBeenCalled();
      });
    });
  });
});
