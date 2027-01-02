import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { renderHook, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { ReactNode } from 'react';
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
import { useDeleteOrganisation } from '.';
import { server } from './useDeleteOrganisation.mocks';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

const Providers = buildTestWrapper().withReactQuery().withTheme().wrapper;
const noticeWrapper = ({ children }: { children: ReactNode }) => (
  <Providers>
    <App>{children}</App>
  </Providers>
);

describe('.useDeleteOrganisation', () => {
  const org_name = 'org_name';
  describe('onSuccess', () => {
    test('should call onSuccess', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () =>
          useDeleteOrganisation({
            onSuccess,
            onError,
          }),
        { wrapper },
      );

      result.current.mutate(org_name);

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

  test.each([
    { code: 'change_unconfirmed', outcome: 'may not have finished' },
    { code: 'service_unavailable', outcome: 'did not finish' },
  ])('says a delete answered $code $outcome', async ({ code, outcome }) => {
    server.use(
      http.delete('/api/v1/orgs/*', () =>
        HttpResponse.json(
          {
            title: 'Service Unavailable',
            code,
            detail: 'try later',
          },
          { status: 503 },
        ),
      ),
    );
    const { result } = renderHook(() => useDeleteOrganisation({}), {
      wrapper: noticeWrapper,
    });

    result.current.mutate(org_name);

    expect(
      await screen.findByText(`Deleting organisation ${org_name} ${outcome}`),
    ).toBeInTheDocument();
  });

  describe('onError', () => {
    beforeEach(() => {
      server.use(API_CONFIG_MOCKS.orgs.org.delete.error());
    });
    test('should call onError', async () => {
      const onSuccess = vi.fn();
      const onError = vi.fn();

      const { result } = renderHook(
        () =>
          useDeleteOrganisation({
            onSuccess,
            onError,
          }),
        { wrapper },
      );

      result.current.mutate(org_name);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(onSuccess).not.toHaveBeenCalled();
      });
    });
  });
});
