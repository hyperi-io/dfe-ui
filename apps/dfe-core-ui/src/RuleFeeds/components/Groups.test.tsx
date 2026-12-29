import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import { render, screen, waitFor } from '@testing-library/react';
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
import { Groups } from './Groups';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/rule-feeds',
  useRouter: () => ({ replace: vi.fn() }),
}));

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const ANALYST = ['rule_groups:read', 'rule_groups:write'];
const as = (permissions: string[], roles = ['data_analyst']) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: { ...ADMIN_MOCKED_RESPONSE, roles, permissions },
  });

const GROUP = {
  feed: 'sigmahq',
  match: { product: ['windows'] },
  include: [],
  exclude: [],
  orgs: ['acme'],
};
const ROW = {
  name: 'windows',
  group: GROUP,
  counts: { items: 1200, running: 1100, held: 60, idle: 40 },
};
const listed = (items: object[], unreachable: string[] = []) =>
  http.get('/api/v1/rule-groups', ({ request }) =>
    HttpResponse.json(pageOf(items, request, { unreachable })),
  );
const lookups = [
  http.get('/api/v1/rule-decisions', ({ request }) =>
    HttpResponse.json(pageOf([], request)),
  ),
  http.get('/api/v1/orgs', ({ request }) =>
    HttpResponse.json(
      pageOf([{ name: 'acme', display_name: 'Acme' }], request),
    ),
  ),
];
const GROUP_URL = '/api/v1/rule-groups/windows';
const stored = http.get(GROUP_URL, () =>
  HttpResponse.json(ROW, { headers: { ETag: '"one"' } }),
);
const refusal = (status: number, code: string) =>
  HttpResponse.json(problem(status, code, 'refused'), { status });

const renderGroups = () => {
  const { wrapper: Wrapper } = buildTestWrapper().withTheme().withReactQuery();
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <Groups />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
  return userEvent.setup();
};

describe('Groups', () => {
  it('shows what each group picks and how its rules stand', async () => {
    server.use(as(ANALYST), listed([ROW]));
    renderGroups();

    expect(await screen.findByText('product: windows')).toBeInTheDocument();
    for (const value of ['1,200', '1,100', '60', '40']) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
  });

  it.each([
    ['no group', [], [], 'No group yet'],
    [
      'an unreadable file',
      [],
      ['rule_groups/bad.yaml'],
      'rule_groups/bad.yaml',
    ],
  ])('with %s says so', async (_, items, unreachable, words) => {
    server.use(as(ANALYST), listed(items, unreachable));
    renderGroups();

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.queryByText('No group yet') !== null).toBe(
      unreachable.length === 0,
    );
  });

  it.each([
    ['a reader', ['rule_groups:read'], ['data_analyst_viewer']],
    ['an org admin', ['rule_groups:read', 'account:write'], ['org_admin']],
  ])('lets %s change nothing', async (_, permissions, roles) => {
    server.use(as(permissions, roles), listed([ROW]));
    renderGroups();

    expect(
      await screen.findByRole('button', { name: 'Delete windows' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: /New group/ })).toBeDisabled();
  });

  it('creates a group that must not be there already, and marks a taken name', async () => {
    const sent: unknown[] = [];
    server.use(
      as(ANALYST),
      listed([]),
      ...lookups,
      http.put('/api/v1/rule-groups/linux', async ({ request }) => {
        sent.push([request.headers.get('If-None-Match'), await request.json()]);
        return refusal(409, 'name_taken');
      }),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: /New group/, hidden: false }),
    );
    await user.type(
      await screen.findByRole('textbox', { name: 'Name' }),
      'linux',
    );
    await user.type(screen.getByRole('combobox', { name: 'Feed' }), 'sigmahq');
    await user.click(screen.getByRole('combobox', { name: 'Organisations' }));
    await user.click(await screen.findByTitle('Acme'));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(
      await screen.findByText(
        'A group of this name is already there, or is waiting for review.',
      ),
    ).toBeInTheDocument();
    expect(sent).toEqual([['*', { ...GROUP, match: {} }]]);
  });

  it.each([
    [412, 'etag_mismatch', 'Somebody else changed this first.'],
    [
      503,
      'deploy_repo_busy',
      'The engine is busy writing another change. Try again.',
    ],
    [403, 'forbidden', 'Your role does not allow this. refused'],
    [422, 'unknown_feed', 'refused'],
  ])('says why a save got %s', async (status, code, words) => {
    const sent: unknown[] = [];
    server.use(
      as(ANALYST),
      listed([ROW]),
      stored,
      ...lookups,
      http.put(GROUP_URL, async ({ request }) => {
        sent.push([request.headers.get('If-Match'), await request.json()]);
        return refusal(status, code);
      }),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: 'Edit windows' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(sent).toEqual([['"one"', GROUP]]);
    expect(
      screen.queryByRole('button', { name: 'Load the new one' }) !== null,
    ).toBe(status === 412);
  });

  it('says a save is waiting for review', async () => {
    server.use(
      as(ANALYST),
      listed([ROW]),
      stored,
      ...lookups,
      http.put(GROUP_URL, () =>
        HttpResponse.json({ ...ROW, review_required: true }, { status: 202 }),
      ),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: 'Edit windows' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('windows is waiting for review'),
    ).toBeInTheDocument();
  });

  it('previews what the form picks', async () => {
    server.use(
      as(ANALYST),
      listed([ROW]),
      stored,
      ...lookups,
      http.post('/api/v1/rule-groups/preview', () =>
        HttpResponse.json({
          items: [
            {
              id: 'r1',
              title: 'Encoded PowerShell',
              level: 'high',
              also_in: [],
            },
          ],
          not_fetched: ['gone'],
        }),
      ),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: 'Edit windows' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Preview' }));

    expect(await screen.findByText('1 rule matches.')).toBeInTheDocument();
    expect(screen.getByText('Not in the feed: gone')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Encoded PowerShell' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['at once', 200, 'Deleted windows'],
    ['for review', 202, 'windows is waiting for review'],
  ])('deletes a group %s', async (_, status, words) => {
    const sent: unknown[] = [];
    server.use(
      as(ANALYST),
      listed([ROW]),
      stored,
      http.delete(GROUP_URL, ({ request }) => {
        sent.push(request.headers.get('If-Match'));
        return HttpResponse.json(
          { ...ROW, review_required: status === 202 },
          { status },
        );
      }),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: 'Delete windows' }),
    );
    const confirm = await screen.findByRole('button', { name: 'Delete' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(sent).toEqual(['"one"']);
  });
});
