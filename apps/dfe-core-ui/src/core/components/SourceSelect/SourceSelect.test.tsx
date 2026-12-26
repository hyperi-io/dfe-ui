import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { SourceSelect } from '.';

const source = (name: string, state: string, deployed: string | null) => ({
  name,
  state,
  enabled: state === 'active',
  deployed_version: deployed,
});

const SOURCES = [
  source('main', 'active', 'v1'),
  source('fortinet', 'dormant', 'v1'),
  source('never-deployed', 'dormant', null),
  source('switched-off', 'disabled', 'v1'),
];

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  http.get('/api/v1/sources', ({ request }) => {
    const enabled = new URL(request.url).searchParams.get('enabled');
    const items = SOURCES.filter(
      (row) => enabled === null || String(row.enabled) === enabled,
    );
    return HttpResponse.json({ items, objects: {}, next_page_token: null });
  }),
);

beforeAll(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  server.listen({ onUnhandledRequest: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

const { wrapper } = buildTestWrapper().withReactQuery().withTheme();

describe('SourceSelect', () => {
  it.each([
    { asked: 'as it stands', withDormant: false, offers: ['main'] },
    {
      asked: 'with dormant ones',
      withDormant: true,
      offers: ['main', 'fortinet (dormant)'],
    },
  ])('offers its sources $asked', async ({ withDormant, offers }) => {
    const user = userEvent.setup();
    render(<SourceSelect withDormant={withDormant} />, { wrapper });

    await user.click(await screen.findByRole('combobox'));

    await waitFor(() =>
      expect(
        [...document.querySelectorAll('.ant-select-item-option-content')].map(
          (option) => option.textContent,
        ),
      ).toEqual(offers),
    );
  });
});
