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
import { useCreateAccount } from '.';
import { TAccountCreateRequestBody, TAccountCreateResponse } from './types';
import { server } from './useCreateAccount.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('.useCreateAccount', () => {
  const requestBody: TAccountCreateRequestBody = {
    username: 'string',
    password: 'string',
    groups: ['string'],
    email: 'string',
    phone: 'string',
    name: 'string',
    org: '',
  };
  describe('onSuccess', () => {
    test('should call onSuccess', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () => useCreateAccount({ onSuccess, onError }),
        { wrapper },
      );

      result.current.mutate(requestBody);

      const expectedResponse: TAccountCreateResponse = {
        username: 'string',
        oidc_id: 'string',
        oidc_type: 'string',
        admin: false,
        org_display_name: '',
        org_enabled: true,
        enabled: true,
        blocked: false,
        disabled_at: '',
        blocked_at: '',
        external: false,
        email_verified: false,
        identities: [],
        password_change_required: false,
        groups: ['string'],
        created_at: 'string',
        updated_at: 'string',
        last_login_at: '',
        email: 'string',
        phone: 'string',
        name: 'string',
        org: '',
      };

      await waitFor(() => {
        expect(result.current).toEqual({
          isPending: false,
          isSuccess: true,
          error: null,
          mutate: expect.any(Function),
          reset: expect.any(Function),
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
      server.use(API_CONFIG_MOCKS.accounts.default.post.error());
    });
    test('should call onError', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () => useCreateAccount({ onSuccess, onError }),
        { wrapper },
      );

      result.current.mutate(requestBody);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(onSuccess).not.toHaveBeenCalled();
      });
    });
  });
});
