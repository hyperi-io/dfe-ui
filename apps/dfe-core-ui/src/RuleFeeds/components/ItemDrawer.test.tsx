import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import type { QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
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
import { ItemDrawer } from './ItemDrawer';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const ANALYST = ['rule_groups:read', 'rule_groups:write'];
const as = (permissions: string[]) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
  });

/** The dialog's own button, which can share its name with the drawer's. */
const confirmButton = async (name: string) => {
  const title = await screen.findByText(new RegExp(`^${name}: `));
  const dialog = title.closest<HTMLElement>('[role="dialog"]');
  return within(dialog ?? document.body).getByRole('button', { name });
};

const RUN = {
  source: 'wef',
  org: 'acme',
  state: 'noisy',
  matches: 4210,
  limit: 100,
  detail: '',
};
const ITEM = {
  id: 'r1',
  title: 'Encoded PowerShell',
  level: 'high',
  tags: ['attack.execution'],
  labels: { product: 'windows' },
  dropped: false,
  groups: ['windows'],
  off: false,
  edited: false,
  author: 'A. Author',
  body: 'title: Encoded PowerShell',
  path: 'rules/windows/encoded.yml',
  link: 'https://example.com/r1',
  runs: [RUN],
};
const URL = '/api/v1/feeds/sigmahq/items/r1';
const CHOICE = `${URL}/choice`;

const read = ({
  item = {},
  choice = null as object | null,
  decisions = [] as object[],
} = {}) => [
  http.get(URL, () => HttpResponse.json({ ...ITEM, ...item })),
  http.get(CHOICE, () =>
    choice
      ? HttpResponse.json({ choice }, { headers: { ETag: '"one"' } })
      : HttpResponse.json(problem(404, 'not_found', 'none'), { status: 404 }),
  ),
  http.get('/api/v1/rule-decisions', ({ request }) =>
    HttpResponse.json(pageOf(decisions, request)),
  ),
];

let queryClient: QueryClient | null = null;

const renderDrawer = () => {
  const builder = buildTestWrapper().withTheme().withReactQuery();
  const { wrapper: Wrapper } = builder;
  render(
    <Wrapper>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <ItemDrawer
            open={{ feed: 'sigmahq', item: 'r1' }}
            onClose={() => {}}
          />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
  queryClient = builder.queryClient;
  return userEvent.setup();
};

describe('ItemDrawer', () => {
  it('shows no run until the overrides are read', async () => {
    let down = true;
    server.use(
      as(ANALYST),
      http.get(CHOICE, () =>
        down
          ? HttpResponse.json(problem(500, 'internal', 'fell over'), {
              status: 500,
            })
          : HttpResponse.json(
              { choice: { sources: { other: { acme: { stop: true } } } } },
              { headers: { ETag: '"one"' } },
            ),
      ),
      ...read({ item: { runs: [] } }),
    );
    const user = renderDrawer();

    expect(
      await screen.findByText(
        'Could not read the overrides',
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^No trial result/)).toBeNull();

    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('button', {
        name: 'Remove the override for acme on other',
      }),
    ).toBeInTheDocument();
  });

  it('shows the rule, its source page and its text', async () => {
    server.use(as(ANALYST), ...read());
    renderDrawer();
    // The title while the rule loads.
    expect(screen.getByText('Rule', { selector: 'div' })).toBeInTheDocument();
    expect(screen.queryByText('r1')).toBeNull();

    expect(await screen.findByText('A. Author')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'https://example.com/r1' }),
    ).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('product: windows')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('Encoded PowerShell', { selector: 'div' }));
  });

  it('does not link an address that is not http or https', async () => {
    server.use(as(ANALYST), ...read({ item: { link: 'javascript:alert(1)' } }));
    renderDrawer();

    expect(await screen.findByText('javascript:alert(1)')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it.each([
    [{ state: 'running' }, 'Runs'],
    [{}, 'Held: 4,210 matches a day, over the limit of 100'],
    [
      { state: 'unmeasured', matches: null, detail: 'timed out' },
      "Held: couldn't be measured: timed out",
    ],
    [
      { state: 'paused', detail: "the source's hunt is turned off" },
      "Not running: the source's hunt is turned off",
    ],
    [{ state: 'stopped' }, 'Stopped by a person'],
  ])('says how it stands for an organisation (%#)', async (run, words) => {
    server.use(as(ANALYST), ...read({ item: { runs: [{ ...RUN, ...run }] } }));
    renderDrawer();

    expect(await screen.findByText(words)).toBeInTheDocument();
  });

  it.each([
    [
      { state: 'rejected', detail: 'no field CommandLine' },
      'Not usable here: no field CommandLine',
    ],
    [
      {
        state: 'waiting',
        detail: 'no source has these events',
        source: 'wef',
        org: 'acme',
      },
      'Waiting: no source has these events (organisation acme, source wef)',
    ],
  ])('says why no source runs it (%#)', async (decision, words) => {
    server.use(
      as(ANALYST),
      ...read({
        item: { runs: [] },
        decisions: [{ feed: 'sigmahq', item: 'r1', ...decision }],
      }),
    );
    renderDrawer();

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.getByText('It runs nowhere yet.')).toBeInTheDocument();
  });

  it('claims no result only once the reasons are in', async () => {
    server.use(
      as(ANALYST),
      http.get('/api/v1/rule-decisions', async ({ request }) => {
        await delay(200);
        return HttpResponse.json(pageOf([], request));
      }),
      ...read({ item: { runs: [] } }),
    );
    renderDrawer();

    expect(await screen.findByText('Where it runs')).toBeInTheDocument();
    expect(screen.queryByText(/No trial result yet/)).toBeNull();
    expect(await screen.findByText(/No trial result yet/)).toBeInTheDocument();
  });

  it('shows no run of a rule that is turned off', async () => {
    server.use(
      as(ANALYST),
      ...read({ item: { off: true, runs: [{ ...RUN, state: 'running' }] } }),
    );
    renderDrawer();

    expect(
      await screen.findByText('It is turned off for every organisation.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Runs')).toBeNull();
  });

  it.each([
    [
      'allows more matches',
      null,
      'Allow for acme on wef',
      'Allow',
      { off: false, sources: { wef: { acme: { limit: 4300, stop: false } } } },
      false,
    ],
    [
      'stops it for one organisation, keeping the others',
      { sources: { wef: { beta: { limit: 5 } } } },
      'Stop for acme on wef',
      'Stop',
      {
        off: false,
        sources: { wef: { beta: { limit: 5 }, acme: { stop: true } } },
      },
      false,
    ],
    [
      'turns it off',
      null,
      'Turn off everywhere',
      'Turn off everywhere',
      { off: true, sources: {} },
      true,
    ],
  ])('%s', async (_, choice, open, confirm, body, destructive) => {
    const sent: unknown[] = [];
    server.use(
      as(ANALYST),
      ...read({ choice }),
      http.put(CHOICE, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ feed: 'sigmahq', item: 'r1', choice: {} });
      }),
    );
    const user = renderDrawer();

    await user.click(await screen.findByRole('button', { name: open }));
    const button = await confirmButton(confirm);
    await waitFor(() => expect(button).toBeEnabled());
    expect(button.classList.contains('ant-btn-dangerous')).toBe(destructive);
    await user.click(button);

    await waitFor(() => expect(sent).toEqual([{ edit: null, ...body }]));
  });

  it.each([
    [
      'Turn off everywhere',
      'Turn off everywhere',
      ['Turn off everywhere', 'Stop for acme on wef'],
    ],
    ['Stop for acme on wef', 'Stop', ['Stop for acme on wef']],
  ])(
    'marks what %s changed while the rule is read again',
    async (open, confirm, off) => {
      server.use(
        as(ANALYST),
        ...read(),
        http.put(CHOICE, () =>
          HttpResponse.json({ feed: 'sigmahq', item: 'r1', choice: {} }),
        ),
      );
      const user = renderDrawer();
      await user.click(await screen.findByRole('button', { name: open }));
      const button = await confirmButton(confirm);
      await waitFor(() => expect(button).toBeEnabled());
      server.use(http.get(URL, () => delay('infinite')));
      await user.click(button);

      expect(
        await screen.findByText('Saved, waiting for the new list'),
      ).toBeInTheDocument();
      for (const name of ['Turn off everywhere', 'Stop for acme on wef']) {
        expect(
          screen.getByRole('button', { name }).hasAttribute('disabled'),
        ).toBe(off.includes(name));
      }
    },
  );

  it.each([
    ['reads the rule again until a new limit applies', 4500, 'Runs'],
    [
      'reads a rule over its limit once',
      100,
      'Held: 4,210 matches a day, over the limit of 100',
    ],
  ])('%s', async (_, limit, words) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    server.use(
      as(ANALYST),
      http.get(URL, () => {
        reads += 1;
        const state = reads > 1 ? 'running' : 'noisy';
        return HttpResponse.json({
          ...ITEM,
          runs: [{ ...RUN, state, limit }],
        });
      }),
      ...read(),
    );
    renderDrawer();
    expect(await screen.findByText(/^Held: 4,210/)).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(reads).toBe(words === 'Runs' ? 2 : 1);
    vi.useRealTimers();
  });

  it('removes the last override with its ETag', async () => {
    const sent: unknown[] = [];
    server.use(
      as(ANALYST),
      ...read({ choice: { sources: { wef: { acme: { limit: 5000 } } } } }),
      http.delete(CHOICE, ({ request }) => {
        sent.push(request.headers.get('If-Match'));
        return HttpResponse.json({ feed: 'sigmahq', item: 'r1', choice: {} });
      }),
    );
    const user = renderDrawer();

    expect(
      await screen.findByText('Up to 5,000 matches a day'),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Remove the override for acme on wef',
      }),
    );
    const confirm = await screen.findByRole('button', {
      name: 'Remove the override',
    });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(sent).toEqual(['"one"']));
  });

  const HELD = { sources: { wef: { acme: { limit: 5000 } } } };

  it('writes nothing over a choice that came with no ETag', async () => {
    server.use(
      as(ANALYST),
      http.get(CHOICE, () => HttpResponse.json({ choice: HELD })),
      ...read(),
    );
    const user = renderDrawer();

    await user.click(
      await screen.findByRole('button', { name: 'Stop for acme on wef' }),
    );

    expect(
      await screen.findByText(/it can read overrides and not change them/),
    ).toBeInTheDocument();
    expect(await confirmButton('Stop')).toBeDisabled();
  });

  it('writes nothing once the newer choice cannot be read', async () => {
    let down = false;
    server.use(
      as(ANALYST),
      http.get(CHOICE, () =>
        down
          ? HttpResponse.json(problem(500, 'internal', 'fell over'), {
              status: 500,
            })
          : HttpResponse.json({ choice: HELD }, { headers: { ETag: '"one"' } }),
      ),
      http.put(CHOICE, () => {
        down = true;
        return HttpResponse.json(problem(412, 'etag_mismatch', 'moved'), {
          status: 412,
        });
      }),
      ...read(),
    );
    const user = renderDrawer();
    await user.click(
      await screen.findByRole('button', { name: 'Stop for acme on wef' }),
    );
    const confirm = await confirmButton('Stop');
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await user.click(
      await screen.findByRole('button', { name: 'Load the new one' }),
    );

    const dialog = within(confirm.closest<HTMLElement>('[role="dialog"]')!);
    expect(
      await dialog.findByText(
        'Could not read the overrides',
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(confirm).toBeDisabled();
  });

  it('disables the actions for a reader', async () => {
    server.use(as(['rule_groups:read']), ...read());
    renderDrawer();

    for (const name of [
      'Turn off everywhere',
      'Allow for acme on wef',
      'Stop for acme on wef',
    ]) {
      expect(await screen.findByRole('button', { name })).toBeDisabled();
    }
  });

  it('keeps the rule when its re-read fails', async () => {
    server.use(as(ANALYST), ...read());
    renderDrawer();
    expect(await screen.findByText('A. Author')).toBeInTheDocument();

    server.use(
      http.get(URL, () =>
        HttpResponse.json(problem(500, 'broken', 'gone'), { status: 500 }),
      ),
    );
    await act(async () => queryClient?.invalidateQueries());

    expect(
      await screen.findByText('Could not read the rule r1'),
    ).toBeInTheDocument();
    expect(screen.getByText('A. Author')).toBeInTheDocument();
  });

  it('says why the rule could not be read', async () => {
    server.use(as(ANALYST), ...read());
    server.use(
      http.get(URL, () =>
        HttpResponse.json(problem(404, 'not_found', 'There is no item r1'), {
          status: 404,
        }),
      ),
    );
    renderDrawer();

    expect(await screen.findByText('There is no item r1')).toBeInTheDocument();
  });
});
