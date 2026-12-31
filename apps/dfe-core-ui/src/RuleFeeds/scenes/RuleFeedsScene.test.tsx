import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { createQueryClient } from '@/core/config/api/queryClient';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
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
import { RuleFeedsScene } from './RuleFeedsScene';

const search = vi.hoisted(() => ({ value: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search.value),
  usePathname: () => '/rule-feeds',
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

const as = (permissions: string[], roles = ['data_analyst']) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: { ...ADMIN_MOCKED_RESPONSE, roles, permissions },
  });
const ANALYST = ['rule_groups:read', 'rule_groups:write'];

const NOISY = {
  state: 'noisy',
  feed: 'sigmahq',
  item: 'r1',
  title: 'Encoded PowerShell',
  level: 'high',
  source: 'wef',
  org: 'acme',
  matches: 4210,
  limit: 100,
};
const decisions = (items: object[]) =>
  http.get('/api/v1/rule-decisions', ({ request }) =>
    HttpResponse.json(pageOf(items, request)),
  );
const CHOICE = '/api/v1/feeds/sigmahq/items/r1/choice';
const noChoice = http.get(CHOICE, () =>
  HttpResponse.json(problem(404, 'not_found', 'Nothing overrules this item'), {
    status: 404,
  }),
);

const createTestClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const renderScene = ({ client = createTestClient() } = {}) => {
  const { wrapper: Wrapper } = buildTestWrapper()
    .withTheme()
    .withWrapper(({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ));
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <RuleFeedsScene />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
  return userEvent.setup();
};

const press = async (
  user: ReturnType<typeof userEvent.setup>,
  row: string,
  confirm: string,
) => {
  await user.click(await screen.findByRole('button', { name: row }));
  const button = await screen.findByRole('button', { name: confirm });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
};

const turnOff = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(
    await screen.findByRole('button', { name: 'More for Encoded PowerShell' }),
  );
  await user.click(
    await screen.findByRole('menuitem', { name: 'Turn off everywhere' }),
  );
};

describe('To decide', () => {
  it.each([
    [NOISY, 'Held: 4,210 matches a day, over the limit of 100'],
    [
      { ...NOISY, state: 'unmeasured', detail: 'timed out' },
      "Held: couldn't be measured: timed out",
    ],
    [
      { ...NOISY, state: 'version_waiting' },
      'New version is noisier: 4,210 matches a day, over the limit of 100. The old version still runs.',
    ],
    [
      {
        ...NOISY,
        state: 'version_waiting',
        matches: null,
        detail: 'timed out',
      },
      "New version couldn't be counted: timed out. The old version still runs.",
    ],
    [
      { ...NOISY, limit: 4500 },
      'Held: 4,210 matches a day, within the limit of 4,500, not applied yet',
    ],
  ])('says why in plain words (%#)', async (row, reason) => {
    server.use(as(ANALYST), decisions([row]));
    renderScene();

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.getByText('To decide (1)')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
  });

  it('counts only what a person can act on', async () => {
    server.use(
      as(ANALYST),
      decisions([{ ...NOISY, state: 'rejected', org: '', source: '' }]),
    );
    search.value = 'tab=decide';
    renderScene();

    expect(await screen.findByText('Nothing to decide')).toBeInTheDocument();
    expect(screen.getByText('To decide (0)')).toBeInTheDocument();
  });

  it.each([
    ['a reader', ['rule_groups:read'], ['data_analyst_viewer']],
    ['an org admin', [...ANALYST, 'account:write'], ['org_admin']],
  ])('disables the actions for %s', async (_, permissions, roles) => {
    server.use(as(permissions, roles), decisions([NOISY]));
    renderScene();

    expect(
      await screen.findByRole('button', {
        name: 'Allow Encoded PowerShell for acme',
      }),
    ).toBeDisabled();
  });

  it('never asks the engine without the right to read', async () => {
    const asked = vi.fn(() => HttpResponse.json({ items: [] }));
    server.use(as(['source:read']), http.get('/api/v1/rule-decisions', asked));
    renderScene();

    expect(
      await screen.findByText('You do not have sufficient permissions'),
    ).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('shows why the decisions could not be read', async () => {
    server.use(
      as(ANALYST),
      http.get('/api/v1/rule-decisions', () =>
        HttpResponse.json(problem(503, 'not_configured', 'No feeds pass'), {
          status: 503,
        }),
      ),
    );
    renderScene();

    expect(await screen.findByText('No feeds pass')).toBeInTheDocument();
  });

  it('allows the measured count rounded up, creating the choice', async () => {
    const sent: unknown[] = [];
    server.use(
      as(ANALYST),
      decisions([NOISY]),
      noChoice,
      http.put(CHOICE, async ({ request }) => {
        sent.push([request.headers.get('If-None-Match'), await request.json()]);
        return HttpResponse.json({ feed: 'sigmahq', item: 'r1', choice: {} });
      }),
    );
    const user = renderScene();

    await user.click(
      await screen.findByRole('button', {
        name: 'Allow Encoded PowerShell for acme',
      }),
    );
    expect(
      await screen.findByText(
        'This rule may match up to 4,300 events a day for acme on wef. To undo it, open the rule from its group, then Remove override.',
      ),
    ).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Allow' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() =>
      expect(sent).toEqual([
        [
          '*',
          {
            off: false,
            edit: null,
            sources: { wef: { acme: { limit: 4300, stop: false } } },
          },
        ],
      ]),
    );
  });

  it.each([
    [412, 'etag_mismatch', 'Somebody else changed this first.', true],
    [
      503,
      'deploy_repo_busy',
      'The engine is busy writing another change. Try again.',
      false,
    ],
    [403, 'forbidden', 'Your role does not allow this. refused', false],
    [422, 'unknown_org', 'refused', false],
    [
      409,
      'name_taken',
      'A change to this is already there, or is waiting for review.',
      false,
    ],
  ])('says why a write got %s', async (status, code, words, reload) => {
    server.use(
      as(ANALYST),
      decisions([NOISY]),
      http.get(CHOICE, () =>
        HttpResponse.json(
          { choice: { sources: { wef: { b: { stop: true } } } } },
          { headers: { ETag: '"one"' } },
        ),
      ),
      http.put(CHOICE, ({ request }) =>
        request.headers.get('If-Match') === '"one"'
          ? HttpResponse.json(problem(status, code, 'refused'), { status })
          : new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = renderScene();

    await press(user, 'Stop Encoded PowerShell for acme', 'Stop');

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Load the new one' }) !== null,
    ).toBe(reload);
  });

  it('says which read failed before a choice is written', async () => {
    server.use(
      as(ANALYST),
      decisions([NOISY]),
      http.get(CHOICE, () =>
        HttpResponse.json(problem(503, 'not_configured', 'No feeds pass'), {
          status: 503,
        }),
      ),
    );
    const user = renderScene();

    await user.click(
      await screen.findByRole('button', {
        name: 'Stop Encoded PowerShell for acme',
      }),
    );

    expect(
      await screen.findByText('Could not read the overrides'),
    ).toBeInTheDocument();
  });

  it('keeps the list and an open dialog when a re-read fails', async () => {
    server.use(as(ANALYST), decisions([NOISY]), noChoice);
    const client = createTestClient();
    const user = renderScene({ client });
    await user.click(
      await screen.findByRole('button', {
        name: 'Stop Encoded PowerShell for acme',
      }),
    );
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    server.use(
      http.get('/api/v1/rule-decisions', () =>
        HttpResponse.json(problem(500, 'internal', 'The engine fell over'), {
          status: 500,
        }),
      ),
    );
    await act(async () => client.invalidateQueries());

    expect(
      await screen.findByText('Could not read what waits on you'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('To decide (1)')).toBeInTheDocument();
  });

  it('marks a saved row until a read after the save works', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      as(ANALYST),
      decisions([NOISY]),
      noChoice,
      http.put(CHOICE, () =>
        HttpResponse.json({ feed: 'sigmahq', item: 'r1', choice: {} }),
      ),
    );
    const user = renderScene();
    const stop = await screen.findByRole('button', {
      name: 'Stop Encoded PowerShell for acme',
    });
    await user.hover(stop);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Stop for acme on wef',
    );
    await user.click(stop);
    expect(
      await screen.findByText(
        /To undo it, open the rule from its group, then Remove override/,
      ),
    ).toBeInTheDocument();
    server.use(
      http.get('/api/v1/rule-decisions', async () => {
        await held;
        return HttpResponse.json(problem(500, 'internal', 'fell over'), {
          status: 500,
        });
      }),
    );
    const confirm = screen.getByRole('button', { name: 'Stop' });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.getByText('Saved, waiting for the new list'),
    ).toBeInTheDocument();
    for (const name of [
      'Allow Encoded PowerShell for acme',
      'Stop Encoded PowerShell for acme',
      'More for Encoded PowerShell',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }

    release();

    expect(
      await screen.findByText("Saved, but the list couldn't be read again"),
    ).toBeInTheDocument();
    const off = screen.getByRole('button', {
      name: 'More for Encoded PowerShell',
    });
    expect(off).toBeDisabled();
    server.use(decisions([NOISY]));

    await user.click(
      within(
        screen.getByText("Saved, but the list couldn't be read again")
          .parentElement ?? document.body,
      ).getByRole('button', { name: 'Try again' }),
    );

    await waitFor(() => expect(off).toBeEnabled());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([
    ['Allow Encoded PowerShell for acme', 'Allow for acme on wef'],
    ['Stop Encoded PowerShell for acme', 'Stop for acme on wef'],
  ])('says in a tooltip what %s reaches', async (name, reach) => {
    server.use(as(ANALYST), decisions([NOISY]));
    const user = renderScene();

    await user.hover(await screen.findByRole('button', { name }));

    expect(await screen.findByRole('tooltip')).toHaveTextContent(reach);
  });

  it('words Allow and Stop, and keeps Turn off everywhere behind more', async () => {
    server.use(as(ANALYST), decisions([NOISY]), noChoice);
    const user = renderScene();

    expect(
      await screen.findByRole('button', {
        name: 'Allow Encoded PowerShell for acme',
      }),
    ).toHaveTextContent('Allow');
    expect(
      screen.getByRole('button', { name: 'Stop Encoded PowerShell for acme' }),
    ).toHaveTextContent('Stop');
    expect(screen.queryByText('Turn off everywhere')).toBeNull();

    await turnOff(user);

    expect(
      await screen.findByRole('dialog', {
        name: 'Turn off everywhere: Encoded PowerShell',
      }),
    ).toBeInTheDocument();
  });

  it.each([
    ['Allow', () => 'Allow Encoded PowerShell for acme'],
    ['Stop', () => 'Stop Encoded PowerShell for acme'],
    ['Turn off everywhere', null],
  ])(
    'keeps a notice after %s, linking to where it is undone',
    async (confirm, button) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      search.value = 'tab=decide';
      server.use(
        as(ANALYST),
        decisions([NOISY]),
        noChoice,
        http.put(CHOICE, () =>
          HttpResponse.json({ feed: 'sigmahq', item: 'r1', choice: {} }),
        ),
      );
      const user = renderScene();

      if (button) {
        await user.click(await screen.findByRole('button', { name: button() }));
      } else {
        await turnOff(user);
      }
      const save = await screen.findByRole('button', { name: confirm });
      await waitFor(() => expect(save).toBeEnabled());
      await user.click(save);
      await screen.findByText('Saved Encoded PowerShell');
      await act(() => vi.advanceTimersByTimeAsync(60_000));

      expect(
        screen.getByRole('link', { name: 'Open the rule to undo this' }),
      ).toHaveAttribute('href', '/rule-feeds?tab=decide&feed=sigmahq&item=r1');

      await user.click(
        screen.getByRole('link', { name: 'Open the rule to undo this' }),
      );

      await waitFor(() =>
        expect(screen.queryByText('Saved Encoded PowerShell')).toBeNull(),
      );
      vi.useRealTimers();
    },
  );

  it('shows the start of the id only where two rows share a name', async () => {
    server.use(
      as(ANALYST),
      decisions([
        { ...NOISY, item: '1a2b3c4d-0000' },
        { ...NOISY, item: '9f8e7d6c-0000' },
        { ...NOISY, item: '55555555-0000', title: 'Whoami' },
        { ...NOISY, item: 'abcd1234-0001', title: 'Twin', feed: 'local' },
        { ...NOISY, item: 'abcd1234-0002', title: 'Twin' },
      ]),
    );
    renderScene();

    expect(await screen.findByText('Id 1a2b3c4d')).toBeInTheDocument();
    expect(screen.getByText('Id 9f8e7d6c')).toBeInTheDocument();
    expect(screen.queryByText('Id 55555555')).toBeNull();
    expect(screen.getByText('Id abcd1234, feed local')).toBeInTheDocument();
    expect(screen.getByText('Id abcd1234, feed sigmahq')).toBeInTheDocument();
  });

  it('says a write is waiting for review', async () => {
    server.use(
      as(ANALYST),
      decisions([NOISY]),
      noChoice,
      http.put(CHOICE, () =>
        HttpResponse.json(
          { feed: 'sigmahq', item: 'r1', choice: {}, review_required: true },
          { status: 202 },
        ),
      ),
    );
    const user = renderScene();

    await turnOff(user);
    const confirm = await screen.findByRole('button', {
      name: 'Turn off everywhere',
    });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    expect(
      await screen.findByText('Encoded PowerShell is waiting for review'),
    ).toBeInTheDocument();
  });
});

describe('tabs', () => {
  const feeds = http.get('/api/v1/feeds', ({ request }) =>
    HttpResponse.json(pageOf([], request)),
  );
  const groups = http.get('/api/v1/rule-groups', ({ request }) =>
    HttpResponse.json(pageOf([], request)),
  );

  it.each([
    [
      'an analyst with nothing waiting',
      ANALYST,
      ['To decide (0)', 'Groups'],
      'Groups',
    ],
    ['a caller with feeds alone', ['feeds:read'], ['Feeds'], 'Feeds'],
    [
      'an admin',
      [...ANALYST, 'feeds:read'],
      ['To decide (0)', 'Groups', 'Feeds'],
      'Groups',
    ],
  ])('gives %s the tabs they may use', async (_, permissions, tabs, open) => {
    server.use(as(permissions), decisions([]), feeds, groups);
    renderScene();

    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(
        tabs,
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
        open,
      ),
    );
    expect(
      screen.getByText(/^Feeds supply rules, and groups choose which/),
    ).toBeInTheDocument();
  });
});

describe('After an engine restart', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['decide', '/api/v1/rule-decisions', 'Nothing to decide'],
    ['groups', '/api/v1/rule-groups', 'No group yet'],
    ['feeds', '/api/v1/feeds', 'No feed yet'],
  ])(
    'the %s tab says the rules are loading, then asks again when told',
    async (tab, url, loaded) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      let asks = 0;
      server.use(
        as([...ANALYST, 'feeds:read']),
        http.get(url, ({ request }) => {
          asks += 1;
          if (asks > 1) return HttpResponse.json(pageOf([], request));
          return HttpResponse.json(problem(503, 'feeds_loading', 'loading'), {
            status: 503,
            headers: { 'Retry-After': '30' },
          });
        }),
        ...(tab === 'decide' ? [] : [decisions([])]),
      );
      search.value = `tab=${tab}`;
      renderScene({ client: createQueryClient() });

      expect(
        await screen.findByText('The rules are still loading'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/could not read/i)).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(asks).toBe(1);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(await screen.findByText(loaded)).toBeInTheDocument();
      expect(asks).toBe(2);
    },
  );
});
