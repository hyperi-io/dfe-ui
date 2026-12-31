import {
  listedOrgs,
  MockIntersectionObserver,
  signedInAs,
} from '@/core/components/OrgChoiceFormItem/OrgChoiceFormItem.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { ApiKeyManagement } from '.';

vi.mock('@/core/components/RbacProtected/hooks/useRbac', () => ({
  useRbac: () => ({ isAuthorized: true, isLoading: false, isError: false }),
}));
vi.mock('@/core/components/AccountGroupSelect', () => ({
  AccountGroupSelect: () => null,
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const KEY = {
  short_token: 'abc',
  name: 'ci-deploy',
  description: 'CI deploys',
  groups: [],
  enabled: true,
  expired: false,
  created_at: '2026-01-01T00:00:00Z',
};

const server = setupServer(
  signedInAs(''),
  listedOrgs,
  API_CONFIG_MOCKS.system.organisation.get.success(),
  http.get(API_CONFIG_MOCKS.apiKeys.default.mockedUrl, ({ request }) => {
    const items = new URL(request.url).searchParams.get('search') ? [] : [KEY];
    return HttpResponse.json({
      items,
      total_size: items.length,
      next_page_token: null,
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const draw = () => {
  const { wrapper: Wrapper } = buildTestWrapper().withReactQuery().withTheme();
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <ApiKeyManagement />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
};

const drawers = [
  {
    drawer: 'Generate',
    open: 'Generate API Key',
    fill: async (user: UserEvent) => {
      await user.type(await screen.findByLabelText(/^Name/), 'ci-new');
      await user.type(screen.getByLabelText(/^Description/), 'CI');
    },
  },
  {
    drawer: 'Clone',
    open: 'Clone API Key',
    fill: async (user: UserEvent) => {
      await user.type(await screen.findByLabelText(/^Description/), ' again');
    },
  },
];

const openAndFill = async (user: UserEvent, row: (typeof drawers)[number]) => {
  await user.click(await screen.findByRole('button', { name: row.open }));
  await row.fill(user);
};

describe('the API key drawers', () => {
  test.each(drawers)(
    '$drawer stays open until the key it asked for comes back',
    async (row) => {
      let answer = () => {};
      server.use(
        http.post(API_CONFIG_MOCKS.apiKeys.default.mockedUrl, async () => {
          await new Promise<void>((resolve) => (answer = resolve));
          return HttpResponse.json({ name: 'ci-new', full_key: 'k' });
        }),
      );
      const user = userEvent.setup();
      draw();
      await openAndFill(user, row);
      await user.click(screen.getByRole('radio', { name: /^No organisation/ }));
      await user.click(screen.getByRole('button', { name: 'Generate' }));

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled(),
      );
      expect(screen.getByLabelText(/^Description/)).toBeDisabled();
      await user.keyboard('{Escape}');
      await delay(0);
      answer();

      expect(await screen.findByText('API Key: ci-new')).toBeVisible();
    },
  );

  test.each(drawers)(
    '$drawer holds Back while a key is shown and then drops its history entry',
    async (row) => {
      server.use(
        http.post(API_CONFIG_MOCKS.apiKeys.default.mockedUrl, () =>
          HttpResponse.json({ name: 'ci-new', full_key: 'k' }),
        ),
      );
      window.history.pushState({ page: 'keys' }, '', window.location.href);
      const user = userEvent.setup();
      draw();
      await openAndFill(user, row);
      await user.click(screen.getByRole('radio', { name: /^No organisation/ }));
      await user.click(screen.getByRole('button', { name: 'Generate' }));
      await screen.findByText('API Key: ci-new');

      await new Promise((resolve) => {
        window.addEventListener('popstate', resolve, { once: true });
        window.history.back();
      });
      expect(window.history.state).toMatchObject({ page: 'keys' });
      expect(screen.getByText('API Key: ci-new')).toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: 'I have copied the API key' }),
      );

      await waitFor(() =>
        expect(window.history.state).toEqual({ page: 'keys' }),
      );
    },
  );

  test.each(drawers)(
    '$drawer warns before Escape drops what was typed',
    async (row) => {
      const user = userEvent.setup();
      draw();
      await openAndFill(user, row);
      await user.keyboard('{Escape}');

      expect(
        await screen.findByText('Potential data loss warning'),
      ).toBeInTheDocument();
      expect(screen.getByLabelText(/^Description/)).toBeInTheDocument();
    },
  );

  test('a clone stays open when its row leaves the list', async () => {
    const user = userEvent.setup();
    draw();
    await screen.findByRole('button', { name: 'Clone API Key' });
    await user.type(screen.getByPlaceholderText('Search'), 'other');
    await openAndFill(user, drawers[1]!);

    await waitFor(() =>
      expect(screen.queryByText('ci-deploy')).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText(/^Description/)).toHaveValue(
      'CI deploys again',
    );
  });
});
