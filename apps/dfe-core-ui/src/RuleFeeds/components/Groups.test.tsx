import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { delay, http, HttpResponse } from 'msw';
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
import { RuleFeedsToolbar } from './RuleFeedsToolbar';

const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/rule-feeds',
  useRouter: () => ({ replace }),
}));

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  // An open form reads again when the reset takes its permissions.
  cleanup();
  server.resetHandlers();
  useAuthStore.getState().reset();
  replace.mockClear();
  vi.useRealTimers();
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
  counts: { items: 1200, running: 1100, held: 60, idle: 40, to_decide: 0 },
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

let queryClient: QueryClient | null = null;

const renderGroups = () => {
  const builder = buildTestWrapper().withTheme().withReactQuery();
  const { wrapper: Wrapper } = builder;
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <RuleFeedsToolbar />
          <Groups />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
  queryClient = builder.queryClient;
  return userEvent.setup();
};

/** Keys go by `keyCode`, which user-event leaves unset. */
const press = (box: HTMLElement, key: 'Enter' | 'Tab') => {
  const keyCode = key === 'Enter' ? 13 : 9;
  fireEvent.keyDown(box, { key, keyCode });
  fireEvent.keyUp(box, { key, keyCode });
};

const addAll = async (
  user: ReturnType<typeof userEvent.setup>,
  box: HTMLElement,
  values: string[],
) => {
  await user.click(box);
  for (const value of values) {
    await user.keyboard(value);
    press(box, 'Enter');
  }
  press(box, 'Tab');
  await user.tab();
};

/** A browser pastes each line break into an input as a space; jsdom drops it. */
const paste = (box: HTMLElement, value: string) => {
  fireEvent.paste(box, { clipboardData: { getData: () => value } });
  fireEvent.change(box, { target: { value: value.replace(/\n/g, ' ') } });
};

const openEdit = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Edit windows' }));
  return screen.findByRole('combobox', { name: 'Feed' });
};

/** A group that moves on, read again as the console does on reconnect. */
const movingGroup = () => {
  const held = { etag: '"one"', feed: GROUP.feed };
  const read = http.get(GROUP_URL, () =>
    HttpResponse.json(
      { ...ROW, group: { ...GROUP, feed: held.feed } },
      { headers: { ETag: held.etag } },
    ),
  );
  const move = () => {
    held.etag = '"two"';
    held.feed = 'theirs';
  };
  const reread = () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  };
  return { read, move, reread };
};

describe('Groups', () => {
  it('shows what each group picks and how its rules stand', async () => {
    server.use(as(ANALYST), listed([ROW]));
    renderGroups();

    expect(await screen.findByText('product: windows')).toBeInTheDocument();
    for (const value of ['1,200', '1,100', '60', '40']) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(
      screen.getByRole('columnheader', { name: 'Held for all' }),
    ).toBeInTheDocument();
  });

  it('links a group to the pack it came from', async () => {
    server.use(
      as([...ANALYST, 'packs:read']),
      listed([{ ...ROW, pack: 'xdr' }]),
      http.get('/api/v1/packs', ({ request }) =>
        HttpResponse.json(
          pageOf([{ name: 'xdr', title: 'Endpoint detection' }], request),
        ),
      ),
    );
    renderGroups();

    expect(
      await screen.findByRole('link', { name: 'From Endpoint detection' }),
    ).toHaveAttribute('href', '/packs?pack=xdr');
  });

  it.each([
    [0, []],
    [24, ['24 to decide']],
  ])('links %s rules to decide on to To decide', async (to_decide, links) => {
    const counts = { ...ROW.counts, to_decide };
    server.use(as(ANALYST), listed([{ ...ROW, counts }]));
    const user = renderGroups();
    await screen.findByText('product: windows');

    const found = screen.queryAllByRole('button', { name: /to decide$/ });
    expect(found.map((link) => link.textContent)).toEqual(links);
    for (const link of found) await user.click(link);

    expect(replace.mock.calls).toEqual(
      links.map(() => ['/rule-feeds?tab=decide', { scroll: false }]),
    );
  });

  it('reads again every 30 s until the rules to decide are counted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    server.use(
      as(ANALYST),
      http.get('/api/v1/rule-groups', ({ request }) => {
        reads += 1;
        const to_decide = reads < 3 ? null : 24;
        const counts = { ...ROW.counts, to_decide };
        return HttpResponse.json(pageOf([{ ...ROW, counts }], request));
      }),
    );
    renderGroups();

    expect(
      await screen.findByText('To decide: working it out'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /to decide$/ })).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    await waitFor(() => expect(reads).toBe(2));
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(
      await screen.findByRole('button', { name: '24 to decide' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('To decide: working it out')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(reads).toBe(3);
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

  it('says to add a feed first where there is none', async () => {
    server.use(
      as([...ANALYST, 'feeds:read']),
      listed([]),
      http.get('/api/v1/feeds', ({ request }) =>
        HttpResponse.json(pageOf([], request)),
      ),
    );
    renderGroups();

    expect(await screen.findByText('No feed yet')).toBeInTheDocument();
    expect(screen.getByText(/^Add a feed first/)).toBeInTheDocument();
  });

  it('checks the label rows before a preview, and the name of a typed feed', async () => {
    server.use(as(ANALYST), listed([]), ...lookups);
    const user = renderGroups();

    await user.click(await screen.findByRole('button', { name: /New group/ }));
    await user.type(
      await screen.findByRole('combobox', { name: 'Feed' }),
      'bad name',
    );
    await user.click(screen.getByRole('button', { name: /Add a label/ }));
    await user.click(screen.getByRole('button', { name: 'Preview' }));

    // The server has no preview handler, so one sent would fail the test.
    expect(await screen.findByText('Give a value')).toBeInTheDocument();
    expect(
      screen.getByText(/^Use letters, digits, - and _ only, at most 128/),
    ).toBeInTheDocument();
  });

  it('says why no feed is suggested, and reads them again', async () => {
    let down = true;
    server.use(
      as([...ANALYST, 'feeds:read']),
      listed([ROW]),
      ...lookups,
      http.get('/api/v1/feeds', ({ request }) =>
        down
          ? refusal(500, 'internal')
          : HttpResponse.json(pageOf([{ name: 'sigmahq', feed: {} }], request)),
      ),
    );
    const user = renderGroups();

    await user.click(await screen.findByRole('button', { name: /New group/ }));
    const problemTitle = 'Could not read the feeds to suggest';
    expect(
      await screen.findByText(problemTitle, {}, { timeout: 4000 }),
    ).toBeInTheDocument();

    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText(problemTitle)).toBeNull());
    await user.click(screen.getByRole('combobox', { name: 'Feed' }));
    expect(await screen.findByTitle('sigmahq')).toBeInTheDocument();
  });

  it('says why no label is suggested, and reads them again', async () => {
    let down = true;
    server.use(
      as([...ANALYST, 'feeds:read']),
      listed([ROW]),
      stored,
      ...lookups,
      http.get('/api/v1/feeds', ({ request }) =>
        HttpResponse.json(
          pageOf([{ name: 'sigmahq', feed: { type: 'sigma' } }], request),
        ),
      ),
      http.get('/api/v1/feeds/sigmahq/items', ({ request }) =>
        down
          ? refusal(500, 'internal')
          : HttpResponse.json(pageOf([], request)),
      ),
    );
    const user = renderGroups();

    await openEdit(user);
    const problemTitle = 'Could not read the labels to suggest';
    expect(
      await screen.findByText(problemTitle, {}, { timeout: 4000 }),
    ).toBeInTheDocument();

    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText(problemTitle)).toBeNull());
  });

  it('stays open while a delete is out, and marks one sent for review', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let read = 0;
    server.use(
      as(ANALYST),
      http.get('/api/v1/rule-groups', ({ request }) => {
        read += 1;
        return read === 1
          ? HttpResponse.json(pageOf([ROW], request))
          : refusal(500, 'internal');
      }),
      ...lookups,
      stored,
      http.delete(GROUP_URL, async () => {
        await held;
        return HttpResponse.json(
          { review_required: true, review_branch: 'review/one' },
          { status: 202 },
        );
      }),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: 'Delete windows' }),
    );
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Delete' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Cancel' }),
      ).toBeDisabled(),
    );
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    answer();

    expect(
      await screen.findByText('windows is waiting for review'),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Sent for review, /)).toBeInTheDocument();
  });

  it('keeps every value typed or pasted into a tags box', async () => {
    const sent: unknown[] = [];
    server.use(
      as([...ANALYST, 'feeds:read']),
      listed([]),
      ...lookups,
      http.get('/api/v1/feeds', ({ request }) =>
        HttpResponse.json(
          pageOf([{ name: 'sigmahq', feed: { type: 'sigma' } }], request),
        ),
      ),
      http.get('/api/v1/feeds/sigmahq/items', ({ request }) =>
        HttpResponse.json(pageOf([], request)),
      ),
      http.put('/api/v1/rule-groups/linux', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...ROW, name: 'linux' });
      }),
    );
    const user = renderGroups();

    await user.click(await screen.findByRole('button', { name: /New group/ }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Name' }),
      'linux',
    );
    await user.type(screen.getByRole('combobox', { name: 'Feed' }), 'sigmahq');
    await user.click(screen.getByRole('button', { name: /Add a label/ }));
    await user.type(
      screen.getByRole('combobox', { name: 'Label 1' }),
      'product',
    );
    const values = screen.getByRole('combobox', { name: 'Values 1' });
    await user.click(values);
    expect(await screen.findByTitle('windows')).toBeInTheDocument();
    // One Tab only: a second would undo a toggled suggestion.
    await addAll(user, values, ['linux', 'macos']);
    const include = screen.getByRole('combobox', {
      name: 'Also these rule ids',
    });
    await addAll(user, include, ['r1']);
    // Typed and left by Tab, with no Enter.
    await user.click(include);
    await user.keyboard('r2');
    press(include, 'Tab');
    await user.tab();
    await user.click(include);
    press(include, 'Enter');
    const exclude = screen.getByRole('combobox', {
      name: 'Never these rule ids',
    });
    await user.click(exclude);
    paste(exclude, 'x1, x2\nx3');
    await user.click(screen.getByRole('combobox', { name: 'Organisations' }));
    await user.click(await screen.findByTitle('Acme'));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          ...GROUP,
          match: { product: ['linux', 'macos'] },
          include: ['r1', 'r2'],
          exclude: ['x1', 'x2', 'x3'],
        },
      ]),
    );
  });

  it('keeps what is typed when the group changes, until asked', async () => {
    const sent: unknown[] = [];
    const group = movingGroup();
    server.use(
      as(ANALYST),
      listed([ROW]),
      group.read,
      ...lookups,
      http.put(GROUP_URL, ({ request }) => {
        sent.push(request.headers.get('If-Match'));
        return refusal(412, 'etag_mismatch');
      }),
    );
    const user = renderGroups();
    const feed = await openEdit(user);
    await user.clear(feed);
    await user.type(feed, 'mine');

    group.move();
    group.reread();

    expect(
      await screen.findByText('This group changed since you opened it.'),
    ).toBeInTheDocument();
    expect(feed).toHaveValue('mine');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Somebody else changed this first.'),
    ).toBeInTheDocument();
    expect(sent).toEqual(['"one"']);
    await user.click(screen.getByRole('button', { name: 'Load the new one' }));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Feed' })).toHaveValue(
        'theirs',
      ),
    );
    expect(
      screen.queryByText('This group changed since you opened it.'),
    ).toBeNull();
  });

  it.each([
    ['the group', GROUP_URL, 'Could not read the group windows'],
    ['the list', '/api/v1/rule-groups', 'Could not read the rule groups'],
  ])(
    'keeps what is typed when a re-read of %s fails',
    async (_, url, words) => {
      let down = false;
      server.use(
        as(ANALYST),
        http.get(url, () =>
          down ? refusal(503, 'not_configured') : undefined,
        ),
        listed([ROW]),
        stored,
        ...lookups,
      );
      const user = renderGroups();
      const feed = await openEdit(user);
      await user.clear(feed);
      await user.type(feed, 'mine');

      down = true;
      await act(async () => queryClient?.invalidateQueries());

      expect(await screen.findByText(words)).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Feed' })).toBe(feed);
      expect(feed).toHaveValue('mine');
    },
  );

  it("keeps an opened group's rules when their re-read fails", async () => {
    let down = false;
    server.use(
      as(ANALYST),
      listed([ROW]),
      ...lookups,
      http.post('/api/v1/rule-groups/preview', () =>
        down
          ? refusal(503, 'not_configured')
          : HttpResponse.json({
              items: [
                { id: 'r1', title: 'Rule 1', level: 'high', also_in: [] },
              ],
              not_fetched: [],
              unreachable: [],
            }),
      ),
    );
    const user = renderGroups();
    await user.click(await screen.findByRole('button', { name: 'Expand row' }));
    expect(await screen.findByText('Rule 1')).toBeInTheDocument();

    down = true;
    await act(async () => queryClient?.invalidateQueries());

    expect(
      await screen.findByText('Could not read the rules of windows'),
    ).toBeInTheDocument();
    expect(screen.getByText('Rule 1')).toBeInTheDocument();
  });

  it('says a save went through when the group reads back changed', async () => {
    const group = movingGroup();
    let saved = false;
    server.use(
      as(ANALYST),
      // The list answers last, so the group reads back before the save settles.
      http.get('/api/v1/rule-groups', async ({ request }) => {
        if (saved) await delay(200);
        return HttpResponse.json(pageOf([ROW], request));
      }),
      group.read,
      ...lookups,
      http.put(GROUP_URL, () => {
        group.move();
        saved = true;
        return HttpResponse.json(ROW);
      }),
    );
    const user = renderGroups();
    await openEdit(user);

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved windows')).toBeInTheDocument();
  });

  it.each([
    [412, 'etag_mismatch', 'Somebody else changed this first.'],
    [
      503,
      'deploy_repo_busy',
      'The engine is busy writing another change. Try again.',
    ],
    [403, 'forbidden', "Your role doesn't allow this. refused"],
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
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Encoded PowerShell' }),
    ).toBeInTheDocument();
  });

  it('leaves the feed suggestions shut when they arrive after the box is left', async () => {
    let answered = false;
    server.use(
      as(ANALYST),
      listed([]),
      http.get('/api/v1/rule-decisions', async ({ request }) => {
        await delay(400);
        answered = true;
        return HttpResponse.json(pageOf([{ feed: 'sigmahq' }], request));
      }),
      ...lookups,
    );
    const user = renderGroups();

    await user.click(await screen.findByRole('button', { name: /New group/ }));
    const feed = await screen.findByRole('combobox', { name: 'Feed' });
    await user.click(feed);
    await user.keyboard('sigmahq');
    await user.tab();
    await waitFor(() => expect(answered).toBe(true));
    await act(() => delay(100));

    expect(feed).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens the feed suggestions on the first click', async () => {
    let answered = false;
    server.use(
      as(ANALYST),
      listed([]),
      http.get('/api/v1/rule-decisions', ({ request }) => {
        answered = true;
        return HttpResponse.json(pageOf([{ feed: 'sigmahq' }], request));
      }),
      ...lookups,
    );
    const user = renderGroups();

    await user.click(await screen.findByRole('button', { name: /New group/ }));
    const feed = await screen.findByRole('combobox', { name: 'Feed' });
    await waitFor(() => expect(answered).toBe(true));
    await act(() => delay(100));
    await user.click(feed);

    expect(feed).toHaveAttribute('aria-expanded', 'true');
  });

  it('says there are unsaved changes before closing a typed-in group', async () => {
    server.use(as(ANALYST), listed([ROW]), ...lookups);
    const user = renderGroups();

    await user.click(await screen.findByRole('button', { name: /New group/ }));
    await user.type(
      await screen.findByRole('textbox', { name: /Name/ }),
      'half',
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument();
  });

  it('names the group it could not read before deleting it', async () => {
    server.use(
      as(ANALYST),
      listed([ROW]),
      http.get(GROUP_URL, () => refusal(503, 'not_configured')),
    );
    const user = renderGroups();

    await user.click(
      await screen.findByRole('button', { name: 'Delete windows' }),
    );

    expect(
      await screen.findByText('Could not read the group windows'),
    ).toBeInTheDocument();
  });

  it('does not read a deleted group as a fault', async () => {
    let gone = false;
    server.use(
      as(ANALYST),
      http.get('/api/v1/rule-groups', async ({ request }) => {
        if (gone) await delay('infinite');
        return HttpResponse.json(pageOf([ROW], request));
      }),
      http.get(GROUP_URL, () =>
        gone
          ? refusal(404, 'not_found')
          : HttpResponse.json(ROW, { headers: { ETag: '"one"' } }),
      ),
      http.delete(GROUP_URL, () => {
        gone = true;
        return HttpResponse.json(ROW);
      }),
    );
    const user = renderGroups();
    await user.click(
      await screen.findByRole('button', { name: 'Delete windows' }),
    );
    const confirm = await screen.findByRole('button', { name: 'Delete' });
    await waitFor(() => expect(confirm).toBeEnabled());

    await user.click(confirm);
    await act(() => delay(200));

    expect(screen.queryByText('Could not read the group windows')).toBeNull();
    expect(await screen.findByText('Deleted windows')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText('Deleted, waiting for the new list'),
    ).toBeInTheDocument();
    for (const name of ['Edit windows', 'Delete windows']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('marks a saved group until the list is back', async () => {
    let saved = false;
    server.use(
      as(ANALYST),
      http.get('/api/v1/rule-groups', async ({ request }) => {
        if (saved) await delay('infinite');
        return HttpResponse.json(pageOf([ROW], request));
      }),
      stored,
      ...lookups,
      http.put(GROUP_URL, () => {
        saved = true;
        return HttpResponse.json(ROW);
      }),
    );
    const user = renderGroups();
    await user.click(
      await screen.findByRole('button', { name: 'Edit windows' }),
    );

    await user.click(await screen.findByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Saved, waiting for the new list'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Edit windows' })).toBeDisabled();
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
