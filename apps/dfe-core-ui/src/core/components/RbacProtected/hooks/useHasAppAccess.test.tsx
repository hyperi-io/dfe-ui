import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { ADMIN_MOCKED_RESPONSE, server } from './hooks.mocks';
import { useHasAppAccess } from './useHasAppAccess';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('useHasAppAccess', () => {
  test.each([
    { permission: 'deployment:admin_links:read', admitted: true },
    { permission: 'library:read', admitted: true },
    { permission: 'deployment:read', admitted: true },
    { permission: 'nothing:read', admitted: false },
  ])(
    '$permission alone admits: $admitted',
    async ({ permission, admitted }) => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: {
            ...ADMIN_MOCKED_RESPONSE,
            permissions: [permission],
          },
        }),
      );

      const { result } = renderHook(() => useHasAppAccess(), { wrapper });

      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.hasAccess).toBe(admitted);
    },
  );
});
