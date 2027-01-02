import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import type { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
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
import { Feeds } from './Feeds';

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

const ADMIN = ['feeds:read', 'feeds:write', 'rule_groups:read', 'task:read'];
const as = (permissions: string[]) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
  });

const FEED = {
  name: 'sigmahq',
  feed: {
    type: 'sigma',
    from: 'git',
    location: 'https://example.com/rules',
    every: '1d',
    enabled: true,
  },
  last_fetch: { state: 'fetched', at: '2026-12-01T10:30:00Z' },
};
const ITEMS = Array.from({ length: 12 }, (_, index) => ({
  id: `r${index + 1}`,
  title: `Rule ${index + 1}`,
  level: 'high',
  tags: [],
  labels: {},
  dropped: false,
  groups: [],
  off: false,
  edited: false,
}));

const BUSY = {
  state: 'busy',
  at: '2026-12-01T10:30:00Z',
  detail: 'another engine is fetching it',
};

const listed = (items: object[], unreachable: string[] = []) =>
  http.get('/api/v1/feeds', ({ request }) =>
    HttpResponse.json(pageOf(items, request, { unreachable })),
  );
const catalogue = http.get('/api/v1/feeds/sigmahq/items', ({ request }) =>
  HttpResponse.json(pageOf(ITEMS, request)),
);
const SYNC = '/api/v1/feeds/sigmahq/sync';
const operation = (fields: object = {}) => ({
  name: 'operations/op1',
  done: false,
  ...fields,
});
const accepted = (sent: unknown[]) =>
  http.post(SYNC, async ({ request }) => {
    sent.push(await request.text());
    return HttpResponse.json(operation(), { status: 202 });
  });
const finished = (fields: object) =>
  http.get('/api/v1/operations/op1', () =>
    HttpResponse.json(operation({ done: true, ...fields })),
  );

let queryClient: QueryClient | null = null;
const readAgain = () => void queryClient?.invalidateQueries();

const renderFeeds = () => {
  const builder = buildTestWrapper().withTheme().withReactQuery();
  const { wrapper: Wrapper } = builder;
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <Feeds />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
  queryClient = builder.queryClient;
  return userEvent.setup();
};

const fetchNow = () =>
  screen.findByRole('button', { name: 'Fetch sigmahq now' });

const HOW_TO_CHANGE =
  'A feed comes with a pack, or is added, changed and removed through the API or the dfe command line.';

describe('Feeds', () => {
  it('shows each feed, its last fetch and how many rules it holds', async () => {
    server.use(as(ADMIN), listed([FEED]), catalogue);
    renderFeeds();

    expect(await screen.findByText('Every day')).toBeInTheDocument();
    expect(screen.getByText('Fetched')).toBeInTheDocument();
    expect(screen.getByText('01 Dec 2026, 10:30')).toBeInTheDocument();
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText(HOW_TO_CHANGE)).toBeInTheDocument();
  });

  it('says why a count of rules is unknown', async () => {
    server.use(
      as(ADMIN),
      listed([FEED]),
      http.get('/api/v1/feeds/sigmahq/items', () =>
        HttpResponse.json({ items: ITEMS.slice(0, 1), next_page_token: '1' }),
      ),
    );
    renderFeeds();

    expect(
      await screen.findByTitle(
        'The engine gave no total, and this feed has more than one rule.',
      ),
    ).toHaveTextContent('Unknown');
  });

  it('keeps a count it could not read again, and says so', async () => {
    let reads = 0;
    server.use(
      as(ADMIN),
      listed([FEED]),
      http.get('/api/v1/feeds/sigmahq/items', ({ request }) => {
        reads += 1;
        return reads === 1
          ? HttpResponse.json(pageOf(ITEMS, request))
          : HttpResponse.json(problem(500, 'internal', 'restarting'), {
              status: 500,
            });
      }),
    );
    renderFeeds();
    expect(await screen.findByText('12')).toBeInTheDocument();

    act(readAgain);

    expect(
      await screen.findByText("(couldn't be read again)"),
    ).toBeInTheDocument();
    expect(screen.getByText('12', { exact: false })).toBeInTheDocument();
  });

  it('leaves the rules out for a role that may not read them', async () => {
    server.use(as(['feeds:read']), listed([FEED]));
    const user = renderFeeds();

    expect(await screen.findByText('Every day')).toBeInTheDocument();
    expect(screen.queryByText('Rules')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Expand row' }));
    expect(
      await screen.findByText(/From https:\/\/example.com\/rules/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/doesn't allow reading/)).toBeNull();
  });

  it.each([
    ['may read packs', [...ADMIN, 'packs:read'], '/packs?pack=xdr'],
    ['may not', ADMIN, null],
  ])('says which pack a feed came from to one who %s', async (_, can, href) => {
    let asked = 0;
    server.use(
      as(can),
      listed([{ ...FEED, pack: 'xdr' }]),
      catalogue,
      http.get('/api/v1/packs', ({ request }) => {
        asked += 1;
        return HttpResponse.json(
          pageOf([{ name: 'xdr', title: 'Endpoint detection' }], request),
        );
      }),
    );
    renderFeeds();

    if (href) {
      expect(
        await screen.findByRole('link', { name: 'From Endpoint detection' }),
      ).toHaveAttribute('href', href);
    } else {
      expect(await screen.findByText('From xdr')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^From/ })).toBeNull();
      expect(asked).toBe(0);
    }
  });

  it.each([
    ['no feed', [], 'No feed yet'],
    ['an unreadable file', ['feeds/bad.yaml'], 'feeds/bad.yaml'],
  ])('with %s says so', async (_, unreachable, words) => {
    server.use(as(ADMIN), listed([], unreachable));
    renderFeeds();

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.queryByText('No feed yet') !== null).toBe(
      unreachable.length === 0,
    );
    expect(screen.getByText(HOW_TO_CHANGE)).toBeInTheDocument();
  });

  it('opens a feed with its problems and its rules a page at a time', async () => {
    server.use(
      as(ADMIN),
      listed([
        {
          ...FEED,
          revision: '0123456789abcdef0123456789abcdef01234567',
          problems: ['bad.yml does not parse'],
          sources_without_rules: { syslog: 'it has no schema' },
        },
      ]),
      catalogue,
    );
    const user = renderFeeds();

    await user.click(await screen.findByRole('button', { name: 'Expand row' }));

    expect(
      await screen.findByText('bad.yml does not parse'),
    ).toBeInTheDocument();
    expect(screen.getByText('syslog: it has no schema')).toBeInTheDocument();
    await user.hover(screen.getByText('0123456789ab'));
    expect(
      await screen.findByText('0123456789abcdef0123456789abcdef01234567'),
    ).toBeInTheDocument();
    const rule = await screen.findByText('Rule 10');
    // Ant Design indents an expanded row's table that has no sibling.
    expect(rule.closest('.ant-table-wrapper')?.matches(':only-child')).toBe(
      false,
    );
    expect(screen.queryByText('Rule 11')).toBeNull();
    expect(screen.getAllByText('High')).toHaveLength(10);
    await user.click(screen.getByTitle('2'));
    expect(await screen.findByText('Rule 11')).toBeInTheDocument();
  });

  it('steps back when a fetch leaves fewer rules than the page starts at', async () => {
    let held = ITEMS;
    server.use(
      as(ADMIN),
      listed([FEED]),
      http.get('/api/v1/feeds/sigmahq/items', ({ request }) =>
        HttpResponse.json(pageOf(held, request)),
      ),
    );
    const user = renderFeeds();
    await user.click(await screen.findByRole('button', { name: 'Expand row' }));
    await user.click(await screen.findByTitle('2'));
    expect(await screen.findByText('Rule 11')).toBeInTheDocument();

    held = ITEMS.slice(0, 5);
    readAgain();

    expect(await screen.findByText('Rule 5')).toBeInTheDocument();
    expect(screen.queryByText('Rule 11')).toBeNull();
  });

  it.each([
    [
      'the new fetch',
      (request: Request) => HttpResponse.json(pageOf([FEED], request)),
      'Fetched',
    ],
    [
      'the fault above the list',
      () => HttpResponse.json(problem(500, 'broken', 'gone'), { status: 500 }),
      'Could not read the feeds',
    ],
  ])(
    'reads a feed busy elsewhere again, and shows %s',
    async (_, next, words) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      let reads = 0;
      server.use(
        as(ADMIN),
        http.get('/api/v1/feeds', ({ request }) => {
          reads += 1;
          return reads === 1
            ? HttpResponse.json(
                pageOf([{ ...FEED, last_fetch: BUSY }], request),
              )
            : next(request);
        }),
        catalogue,
      );
      renderFeeds();
      expect(
        await screen.findByText('A fetch is already running'),
      ).toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(12_000));

      expect(await screen.findByText(words)).toBeInTheDocument();
      expect(screen.getByText('sigmahq')).toBeInTheDocument();
      vi.useRealTimers();
    },
  );

  const onRecord = {
    state: 'failed',
    detail: 'no such branch',
    at: '2026-12-01T10:30:00Z',
  };

  it.each([
    [{ response: { state: 'fetched' } }, 'status', 'Fetched'],
    [
      { error: { title: 'Error', status: 500, detail: onRecord.detail } },
      'alert',
      'Failed',
      onRecord,
    ],
    [
      { error: { title: 'Error', status: 500, detail: 'no such branch' } },
      'alert',
      "The feed was not fetched: check the feed's settings, then fetch it again.Details: no such branch",
    ],
    [
      {
        error: {
          title: 'Error',
          status: 500,
          detail: 'No valid credentials provided',
        },
      },
      'alert',
      "Sign-in was rejected: check the feed's secret path and username.",
    ],
    [
      {
        response: { state: 'busy', detail: 'another engine is fetching it' },
      },
      'status',
      'A fetch is already running',
    ],
  ])(
    'polls a fetch until it is done (%#)',
    async (result, role, words, last?) => {
      let polls = 0;
      // The engine records a busy fetch on the feed itself.
      const busy = words === 'A fetch is already running';
      server.use(
        as(ADMIN),
        listed([{ ...FEED, last_fetch: busy ? BUSY : (last ?? null) }]),
        catalogue,
        accepted([]),
        http.get('/api/v1/operations/op1', () => {
          polls += 1;
          return HttpResponse.json(
            operation(polls > 1 ? { done: true, ...result } : {}),
          );
        }),
      );
      const user = renderFeeds();

      await user.click(await fetchNow());

      await waitFor(
        () => expect(screen.getByRole(role)).toHaveTextContent(words),
        { timeout: 4000 },
      );
      expect(polls).toBe(2);
    },
    10_000,
  );

  it.each([
    [
      'a refused git sign-in',
      'git',
      { state: 'failed', detail: 'No valid credentials provided' },
      [
        'Details: No valid credentials provided',
        "Sign-in was rejected: check the feed's secret path and username.",
      ],
    ],
    [
      'a refused API key',
      'valhalla',
      { state: 'failed', detail: "Client error '401 Unauthorized'" },
      [
        "Details: Client error '401 Unauthorized'",
        "Sign-in was rejected: check the feed's secret path.",
      ],
    ],
    [
      'a source that was not reached',
      'git',
      { state: 'failed', detail: "Failed to resolve 'git.invalid'" },
      [
        "Details: Failed to resolve 'git.invalid'",
        "The source could not be reached: check the feed's location.",
      ],
    ],
    [
      'a failure of any other kind',
      'git',
      { state: 'failed', detail: "Kept(host='git.invalid'): TimeoutError" },
      [
        "Details: Kept(host='git.invalid'): TimeoutError",
        "The feed was not fetched: check the feed's settings, then fetch it again.",
      ],
    ],
    [
      'a fetch running elsewhere',
      'git',
      { state: 'busy', detail: 'another engine is fetching it' },
      ['A fetch is already running'],
    ],
  ])('words %s for a person', async (_, from, last, words) => {
    server.use(
      as(ADMIN),
      listed([
        {
          ...FEED,
          feed: { ...FEED.feed, from },
          last_fetch: { ...last, at: '2026-12-01T10:30:00Z' },
        },
      ]),
      catalogue,
    );
    renderFeeds();

    for (const line of words) {
      expect(await screen.findByText(line)).toBeInTheDocument();
    }
    expect(screen.queryByText(/another engine/i)).toBeNull();
  });

  it.each([
    [
      "broken.yml: ParserError: expected ',' or ']'",
      [
        'broken.yml could not be read: correct it at the source, then fetch again.',
        "Details: ParserError: expected ',' or ']'",
      ],
    ],
    [
      'two.yml: a rule in it has no detection, so it may be cut short',
      ['two.yml: a rule in it has no detection, so it may be cut short'],
    ],
  ])('words the file problem "%s"', async (problem, lines) => {
    server.use(
      as(ADMIN),
      listed([{ ...FEED, problems: [problem] }]),
      catalogue,
    );
    const user = renderFeeds();

    await user.click(await screen.findByRole('button', { name: 'Expand row' }));

    const item = (await screen.findByText(lines[0] ?? '')).closest('li');
    expect(item?.textContent).toBe(lines.join(''));
  });

  it.each([
    ['git', true],
    ['files', false],
  ])('names the branch of a %s feed: %s', async (from, named) => {
    server.use(
      as(ADMIN),
      listed([{ ...FEED, feed: { ...FEED.feed, from, branch: 'main' } }]),
      catalogue,
    );
    const user = renderFeeds();

    await user.click(await screen.findByRole('button', { name: 'Expand row' }));

    const source = await screen.findByText(/^From https/);
    expect(source.textContent?.includes('branch main')).toBe(named);
  });

  it('keeps what a fetch came to when the screen widens', async () => {
    let wide = false;
    const listeners: ((event: { matches: boolean }) => void)[] = [];
    const media = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          get matches() {
            return wide;
          },
          media: query,
          addListener: (listener: (typeof listeners)[number]) =>
            listeners.push(listener),
          removeListener: () => undefined,
          addEventListener: (_: string, listener: (typeof listeners)[number]) =>
            listeners.push(listener),
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    server.use(
      as(ADMIN),
      listed([FEED]),
      catalogue,
      accepted([]),
      finished({ response: { state: 'unchanged' } }),
    );
    const user = renderFeeds();
    await user.click(await fetchNow());
    expect(await screen.findByText('Nothing new')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Type' })).toBeNull();

    wide = true;
    act(() => listeners.forEach((listener) => listener({ matches: true })));

    expect(
      await screen.findByRole('columnheader', { name: 'Type' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Nothing new')).toBeInTheDocument();
    media.mockRestore();
  });

  it.each([
    ['fetched', 'Fetched', false],
    ['held', 'The list changed since you looked. Review it again.', true],
  ])(
    'sends the hash that was shown and says when the fetch comes back %s',
    async (state, words, again) => {
      const sent: unknown[] = [];
      server.use(
        as(ADMIN),
        listed([
          {
            ...FEED,
            last_fetch: {
              state: 'held',
              at: '2026-12-01T10:30:00Z',
              stops: ['wef_one', 'wef_two'],
              stops_titles: { wef_one: 'Encoded command' },
              stops_hash: 'abc',
            },
          },
        ]),
        catalogue,
        accepted(sent),
        finished({ response: { state } }),
      );
      const user = renderFeeds();

      await user.click(
        await screen.findByRole('button', {
          name: 'Review the held fetch of sigmahq',
        }),
      );
      expect(await screen.findByText('wef_two')).toBeInTheDocument();
      expect(
        screen.getByText('This fetch would stop 2 running rules:'),
      ).toBeInTheDocument();
      expect(screen.getByText('Encoded command')).toBeInTheDocument();
      expect(screen.queryByText('wef_one')).toBeNull();
      expect(sent).toEqual([]);
      await user.click(
        screen.getByRole('button', { name: 'Fetch and stop them' }),
      );

      await waitFor(() => expect(sent).toEqual(['{"confirm":"abc"}']));
      expect(await screen.findByRole('status')).toHaveTextContent(words);
      if (again) {
        expect(
          screen.getByRole('button', {
            name: 'Review the held fetch of sigmahq',
          }),
        ).toBeEnabled();
      }
    },
  );

  it('confirms the held fetch that was opened, whatever is read since', async () => {
    const sent: unknown[] = [];
    const hold = (rule: string, hash: string) => ({
      ...FEED,
      last_fetch: {
        state: 'held',
        at: '2026-12-01T10:30:00Z',
        stops: [rule],
        stops_hash: hash,
      },
    });
    let feed = hold('wef_one', 'abc');
    let reads = 0;
    server.use(
      as(ADMIN),
      http.get('/api/v1/feeds', ({ request }) => {
        reads += 1;
        return HttpResponse.json(pageOf([feed], request));
      }),
      catalogue,
      accepted(sent),
      finished({ response: { state: 'fetched' } }),
    );
    const user = renderFeeds();
    await user.click(
      await screen.findByRole('button', {
        name: 'Review the held fetch of sigmahq',
      }),
    );
    expect(await screen.findByText('wef_one')).toBeInTheDocument();

    feed = hold('wef_two', 'def');
    const before = reads;
    readAgain();
    await waitFor(() => expect(reads).toBeGreaterThan(before));
    await waitFor(() => expect(queryClient?.isFetching()).toBe(0));

    expect(screen.getByText('wef_one')).toBeInTheDocument();
    expect(screen.queryByText('wef_two')).toBeNull();
    await user.click(
      screen.getByRole('button', { name: 'Fetch and stop them' }),
    );
    await waitFor(() => expect(sent).toEqual(['{"confirm":"abc"}']));
  });

  it.each([
    ['overflows', 500, 1],
    ['fits', 200, 0],
  ])(
    'says what a held fetch does, and that a list which %s scrolls',
    async (_, height, notes) => {
      const tall = vi
        .spyOn(Element.prototype, 'scrollHeight', 'get')
        .mockReturnValue(height);
      const shown = vi
        .spyOn(Element.prototype, 'clientHeight', 'get')
        .mockReturnValue(240);
      server.use(
        as(ADMIN),
        listed([
          {
            ...FEED,
            last_fetch: {
              state: 'held',
              at: '2026-12-01T10:30:00Z',
              stops: ['wef_one', 'wef_two'],
              stops_hash: 'abc',
            },
          },
        ]),
        catalogue,
      );
      const user = renderFeeds();

      await user.click(
        await screen.findByRole('button', {
          name: 'Review the held fetch of sigmahq',
        }),
      );

      expect(
        await screen.findByText(
          'They stop, and run again if a later fetch brings them back, unless they then match too much.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryAllByText('2 rules, scroll for the rest.'),
      ).toHaveLength(notes);
      tall.mockRestore();
      shown.mockRestore();
    },
  );

  it.each([
    ['keeps polling after a refused read', 429, 'Fetched', 2],
    ['stops polling an operation the engine has lost', 404, 'refused', 1],
  ])(
    '%s',
    async (_, status, words, asks) => {
      let polls = 0;
      server.use(
        as(ADMIN),
        listed([{ ...FEED, last_fetch: null }]),
        catalogue,
        accepted([]),
        http.get('/api/v1/operations/op1', () => {
          polls += 1;
          return polls > 1
            ? HttpResponse.json(
                operation({ done: true, response: { state: 'fetched' } }),
              )
            : HttpResponse.json(problem(status, 'code', 'refused'), { status });
        }),
      );
      const user = renderFeeds();

      await user.click(await fetchNow());

      expect(
        await screen.findByText(words, {}, { timeout: 4000 }),
      ).toBeInTheDocument();
      expect(polls).toBe(asks);
    },
    10_000,
  );

  it.each([
    [409, 'feed_off', "Feed 'sigmahq' is switched off"],
    [503, 'not_configured', 'This engine runs no fetches'],
  ])('says why a fetch got %s', async (status, code, detail) => {
    server.use(
      as(ADMIN),
      listed([FEED]),
      catalogue,
      http.post(SYNC, () =>
        HttpResponse.json(problem(status, code, detail), { status }),
      ),
    );
    const user = renderFeeds();

    await user.click(await fetchNow());

    expect(await screen.findByText(detail)).toBeInTheDocument();
  });

  it.each([
    ['a reader', ['feeds:read'], true],
    ['a feed switched off', ADMIN, false],
  ])('offers no fetch to %s', async (_, permissions, enabled) => {
    server.use(
      as(permissions),
      listed([{ ...FEED, feed: { ...FEED.feed, enabled } }]),
      catalogue,
    );
    renderFeeds();

    expect(await fetchNow()).toBeDisabled();
  });
});
