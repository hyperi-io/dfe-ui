import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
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
import { PacksScene } from './PacksScene';

const search = vi.hoisted(() => ({ value: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search.value),
  usePathname: () => '/packs',
  useRouter: () => ({ replace: vi.fn() }),
}));

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  search.value = '';
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const as = (permissions: string[], roles = ['platform_admin']) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: { ...ADMIN_MOCKED_RESPONSE, roles, permissions },
  });
const ADMIN = ['packs:read', 'packs:write'];

const SUMMARY = {
  name: 'xdr',
  title: 'Endpoint detection',
  summary: 'Sources and rules for endpoints.',
  licence: 'BUSL-1.1',
  version: '1.2.0',
  installed_version: null as string | null,
  update_available: false,
  orgs: [] as string[],
  problem: null as string | null,
  review: null as { branch: string; change: string; url: string | null } | null,
};
const INSTALLED = {
  ...SUMMARY,
  installed_version: '1.2.0',
  orgs: ['acme'],
};
const DETAIL = {
  ...SUMMARY,
  contents: [
    { kind: 'feeds', name: 'sigmahq' },
    { kind: 'sources', name: 'linux' },
    { kind: 'sources', name: 'windows' },
  ],
  needs_dfe: '>=2.2.7',
  needs_packs: [] as string[],
  needs_apps: [
    { app: 'dfe-transform-elastic', source: 'linux' },
    { app: 'dfe-transform-elastic', source: 'windows' },
  ],
  parameters: [] as object[],
  objects: [] as object[],
  unfinished: null as string[] | null,
};

const listOf = (items: object[]) =>
  http.get('/api/v1/packs', ({ request }) =>
    HttpResponse.json(pageOf(items, request)),
  );
const detailOf = (detail: object) =>
  http.get('/api/v1/packs/xdr', () => HttpResponse.json(detail));

const renderScene = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const { wrapper: Wrapper } = buildTestWrapper()
    .withTheme()
    .withWrapper(({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ));
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <PacksScene />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
  return userEvent.setup();
};

const openPack = () => {
  search.value = 'pack=xdr';
  return renderScene();
};

describe('the list', () => {
  const review = { branch: 'dfe/review/x', change: 'update', url: null };

  it('puts the state a person must act on first', async () => {
    const named = (name: string, over: object) => ({
      ...INSTALLED,
      ...over,
      name,
      title: name,
    });
    server.use(
      as(ADMIN),
      listOf([
        named('a-available', { installed_version: null, orgs: [] }),
        named('b-installed', {}),
        named('c-update', { update_available: true }),
        named('d-review', { review }),
        named('e-problem', { problem: 'pack.yaml is broken' }),
      ]),
    );
    renderScene();

    await screen.findByText('e-problem');
    const rows = screen
      .getAllByRole('row')
      .map((row) => row.textContent ?? '')
      .filter((text) => /^[a-e]-/.test(text));
    expect(rows.map((text) => text[0])).toEqual(['e', 'd', 'c', 'b', 'a']);
    for (const [index, state] of [
      'Problem',
      'Waiting for review',
      'Update available',
      'Installed',
      'Available',
    ].entries()) {
      expect(rows[index]).toContain(state);
    }
  });
});

describe('the drawer', () => {
  it('says what an install would bring and what it needs', async () => {
    server.use(as(ADMIN), listOf([SUMMARY]), detailOf(DETAIL));
    openPack();

    const drawer = within(await screen.findByRole('dialog'));
    expect(await drawer.findByText('Sources (2)')).toBeInTheDocument();
    expect(drawer.getByText('Rule feeds (1)')).toBeInTheDocument();
    expect(drawer.getByText('windows')).toBeInTheDocument();
    expect(drawer.getByText('DFE 2.2.7 or later')).toBeInTheDocument();
    expect(
      drawer.getByText('dfe-transform-elastic for the sources linux, windows'),
    ).toBeInTheDocument();
  });

  it('says which installed objects changed since', async () => {
    server.use(
      as(ADMIN),
      listOf([INSTALLED]),
      detailOf({
        ...DETAIL,
        ...INSTALLED,
        objects: [
          { kind: 'sources', name: 'linux', state: 'edited', applied: true },
          { kind: 'rules', name: 'cold', state: 'missing', applied: null },
          { kind: 'sources', name: 'mac', state: 'installed', applied: false },
        ],
      }),
    );
    openPack();

    expect(
      await screen.findByText('Edited since. An update keeps the edits.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Deleted since. An update leaves it deleted.'),
    ).toBeInTheDocument();
    expect(screen.getByText('No table yet.')).toBeInTheDocument();
  });

  it('gives a note every object of a kind shares once', async () => {
    const waiting = (name: string) => ({
      kind: 'console/dashboards',
      name,
      state: 'installed',
      applied: false,
    });
    server.use(
      as(ADMIN),
      listOf([INSTALLED]),
      detailOf({
        ...DETAIL,
        ...INSTALLED,
        objects: [waiting('linux'), waiting('windows')],
      }),
    );
    openPack();

    expect(await screen.findAllByText('Not in the console yet.')).toHaveLength(
      1,
    );
  });

  it('shows the engine’s words for a read it refused', async () => {
    server.use(
      as(ADMIN),
      listOf([SUMMARY]),
      http.get('/api/v1/packs/xdr', () =>
        HttpResponse.json(problem(404, 'not_found', "Pack 'xdr' not found"), {
          status: 404,
        }),
      ),
    );
    openPack();

    expect(await screen.findByText("Pack 'xdr' not found")).toBeInTheDocument();
  });
});
