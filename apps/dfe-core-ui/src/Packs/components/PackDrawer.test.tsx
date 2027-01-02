import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import { PacksScene } from '@/Packs/scenes/PacksScene';
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { delay, http, HttpResponse, type JsonBodyType } from 'msw';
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

vi.mock('@/core/config/engineTimeout', async (actual) => ({
  ...(await actual<object>()),
  ENGINE_WRITE_DEADLINE_MS: 4000,
}));
const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('pack=xdr'),
  usePathname: () => '/packs',
  useRouter: () => ({ replace }),
}));

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  replace.mockClear();
  useAuthStore.getState().reset();
  vi.useRealTimers();
});
afterAll(() => server.close());

const as = (
  permissions = ['packs:read', 'packs:write'],
  roles = ['platform_admin'],
) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: {
      ...ADMIN_MOCKED_RESPONSE,
      roles,
      permissions,
      org_id: 'acme',
    },
  });

const SECRET = {
  name: 'shop_key',
  type: 'string',
  description: 'Where the key is kept.',
  secret: true,
  default: 'env:SHOP_KEY',
  value: null as string | null,
};
const NUMBER = {
  name: 'limit',
  type: 'integer',
  description: 'The most matches a day.',
  secret: false,
  default: 100,
  value: null as number | null,
};
const FRESH = {
  name: 'xdr',
  title: 'Endpoint detection',
  summary: 'Sources and rules for endpoints.',
  licence: 'BUSL-1.1',
  version: '1.2.0',
  installed_version: null as string | null,
  update_available: false,
  orgs: [] as string[],
  problem: null,
  review: null as object | null,
  contents: [],
  parameters: [SECRET, NUMBER],
  objects: [] as object[],
};
const INSTALLED = {
  ...FRESH,
  installed_version: '1.2.0',
  orgs: ['acme'],
  parameters: [SECRET, { ...NUMBER, value: 5 }],
};
const answer = (over: object = {}) => ({
  pack: 'xdr',
  change: 'install',
  dry_run: false,
  changed: true,
  objects: [{ kind: 'sources', name: 'linux', action: 'create' }],
  warnings: [],
  ...over,
});

const URL = '/api/v1/packs/xdr';
const read = (detail: object) => [
  http.get('/api/v1/packs', ({ request }) =>
    HttpResponse.json(pageOf([detail], request)),
  ),
  http.get(URL, () => HttpResponse.json(detail as JsonBodyType)),
  http.get('/api/v1/orgs', ({ request }) =>
    HttpResponse.json(
      pageOf([{ name: 'acme', display_name: 'Acme' }], request),
    ),
  ),
];
const sent: unknown[] = [];
const post = (route: string, body: object, status = 200) =>
  http.post(`${URL}/${route}`, async ({ request }) => {
    const text = await request.text();
    sent.push(text ? JSON.parse(text) : null);
    return HttpResponse.json(body as JsonBodyType, { status });
  });
const refusal = (route: string, status: number, code: string, more = {}) =>
  post(
    route,
    { ...problem(status, code, `Refused: ${code}`), ...more },
    status,
  );

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const renderDrawer = (client = newClient()) => {
  sent.length = 0;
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

type User = ReturnType<typeof userEvent.setup>;

const press = async (user: User, name: string | RegExp) => {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
};

/** Opens the install form and names an organisation. */
const startInstall = async (user: User) => {
  await press(user, 'Install');
  await user.click(
    await screen.findByRole('combobox', { name: /Organisations/ }),
  );
  await user.click(await screen.findByTitle('Acme'));
};

describe('installing', () => {
  it('sends null for a field left alone and shows what the write answered', async () => {
    server.use(
      as(),
      ...read(FRESH),
      post('plan', answer({ dry_run: true, warnings: ['wef takes these'] })),
      post(
        'install',
        answer({
          objects: [{ kind: 'sources', name: 'linux', action: 'keep' }],
          warnings: ['wef takes these'],
          sources_pending: ['linux'],
        }),
      ),
    );
    const user = renderDrawer();
    await startInstall(user);

    expect(screen.getByText(/Never type the secret itself/)).toBeVisible();
    await press(user, 'Check');
    expect(await screen.findByText('Will be created')).toBeInTheDocument();
    expect(screen.getByText('wef takes these')).toBeInTheDocument();
    await press(user, 'Install');

    expect(
      await screen.findByText('Installed Endpoint detection'),
    ).toBeInTheDocument();
    const body = {
      orgs: ['acme'],
      parameters: { shop_key: null, limit: null },
    };
    expect(sent).toEqual([{ ...body, change: 'install' }, body]);
    expect(
      screen.getByText('Tables still to be created for: linux'),
    ).toBeInTheDocument();
    // The engine planned again at the write, so the answer is what counts.
    expect(screen.getByText('Edited, so the edits stayed')).toBeInTheDocument();
    expect(screen.queryByText('Created')).toBeNull();
    await user.click(screen.getByText('Close', { selector: 'button span' }));
    expect(screen.queryByText('Installed Endpoint detection')).toBeNull();
  });

  it.each([
    ['as typed', 'vault:kv/shop#key', 'vault:kv/shop#key'],
    ['as unset where it is only spaces', '   ', null],
  ])('sends a secret’s reference %s', async (_, typed, shop_key) => {
    server.use(as(), ...read(FRESH), post('plan', answer({ dry_run: true })));
    const user = renderDrawer();
    await startInstall(user);

    await user.type(screen.getByLabelText('shop_key'), typed);
    await press(user, 'Check');

    await screen.findByText('Will be created');
    expect(sent[0]).toMatchObject({
      parameters: { shop_key },
    });
  });

  it('asks again once a value changes', async () => {
    server.use(as(), ...read(FRESH), post('plan', answer({ dry_run: true })));
    const user = renderDrawer();
    await startInstall(user);
    await press(user, 'Check');
    const install = screen.getByRole('button', { name: 'Install' });
    await waitFor(() => expect(install).toBeEnabled());

    await user.type(screen.getByLabelText('limit'), '7');

    expect(install).toBeDisabled();
  });

  it.each([
    [
      409,
      'pack_object_taken',
      { objects: ['sources/linux', 'feeds/sigmahq'] },
      ['Delete what is already there', 'dfe feeds delete sigmahq'],
    ],
    [422, 'unknown_org', {}, []],
    [422, 'invalid_pack', {}, []],
    [
      409,
      'pack_needs_unmet',
      { objects: ['dfe-transform-elastic'] },
      ['In the way: dfe-transform-elastic'],
    ],
  ])(
    'offers no install for a refused plan: %s %s',
    async (status, code, more, advice) => {
      server.use(as(), ...read(FRESH), refusal('plan', status, code, more));
      const user = renderDrawer();
      await startInstall(user);
      await press(user, 'Check');

      expect(await screen.findByText(`Refused: ${code}`)).toBeInTheDocument();
      for (const words of advice) {
        expect(screen.getByText(words, { exact: false })).toBeInTheDocument();
      }
      expect(screen.getByRole('button', { name: 'Install' })).toBeDisabled();
    },
  );

  it.each([
    [409, 'conflict'],
    [409, 'pack_in_review'],
    [422, 'pack_content_refused'],
  ])(
    'keeps the form and says why the install failed: %s %s',
    async (status, code) => {
      server.use(
        as(),
        ...read(FRESH),
        post('plan', answer({ dry_run: true })),
        refusal('install', status, code),
      );
      const user = renderDrawer();
      await startInstall(user);
      await press(user, 'Check');
      await press(user, 'Install');

      expect(await screen.findByText(`Refused: ${code}`)).toBeInTheDocument();
      expect(screen.getAllByTitle('Acme')[0]).toHaveClass(
        'ant-select-selection-item',
      );
      expect(screen.queryByText(/^Installed Endpoint/)).toBeNull();
    },
  );

  it.each([
    [
      'no answer in time',
      async () => {
        await delay('infinite');
        return HttpResponse.json(answer());
      },
      'The engine did not answer in 4 s',
      'unknown',
    ],
    [
      'a lost connection',
      () => HttpResponse.error(),
      'The DFE engine did not answer',
      'unknown',
    ],
    [
      "a gateway's own page",
      () => HttpResponse.html('<p>Bad gateway</p>', { status: 504 }),
      /answered 504 with a web page/,
      'unknown',
    ],
    [
      "the engine's own refusal",
      () =>
        HttpResponse.json(problem(503, 'gitops_unavailable', 'try again'), {
          status: 503,
        }),
      'try again',
      'no',
    ],
  ])(
    'says if the change may have been made: %s',
    async (_, reply, words, made) => {
      server.use(
        as(),
        ...read(FRESH),
        post('plan', answer({ dry_run: true })),
        http.post(`${URL}/install`, reply),
      );
      const user = renderDrawer();
      await startInstall(user);
      await press(user, 'Check');
      await press(user, 'Install');

      expect(
        await screen.findByText(words, {}, { timeout: 8000 }),
      ).toBeInTheDocument();
      if (made === 'unknown') {
        expect(
          screen.getByText('No answer about Endpoint detection'),
        ).toBeVisible();
        expect(screen.getByText(/may still have been made/)).toBeVisible();
        // What was typed stays, and only a fresh check can write it again.
        expect(screen.getByRole('button', { name: 'Install' })).toBeDisabled();
        await press(user, 'Check');
        await waitFor(() => expect(sent).toHaveLength(2));
        expect(sent[1]).toMatchObject({ orgs: ['acme'] });
      } else {
        expect(screen.queryByText(/may still have been made/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
      }
    },
  );
});

describe('a write in flight', () => {
  it('keeps the buttons off in a drawer opened again', async () => {
    let writes = 0;
    server.use(
      as(),
      ...read(INSTALLED),
      post('plan', answer({ change: 'remove', dry_run: true })),
      http.post(`${URL}/remove`, async () => {
        writes += 1;
        await delay('infinite');
      }),
    );
    const client = newClient();
    const user = renderDrawer(client);
    await press(user, 'Remove');
    await press(user, 'Remove');
    await waitFor(() => expect(writes).toBe(1));

    cleanup();
    renderDrawer(client);

    await waitFor(() =>
      expect(
        client.getQueryState(QUERY_KEYS.packs.detail('xdr'))?.fetchStatus,
      ).toBe('idle'),
    );
    expect(
      await screen.findByRole('button', { name: 'Remove' }),
    ).toBeDisabled();
  });

  it.each([
    [
      'install',
      FRESH,
      async (user: User) => {
        await startInstall(user);
        await press(user, 'Check');
      },
      'Install',
    ],
    ['remove', INSTALLED, (user: User) => press(user, 'Remove'), 'Remove'],
  ])(
    'can’t be sent twice or closed: %s',
    async (change, detail, start, button) => {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      let writes = 0;
      server.use(
        as(),
        ...read(detail),
        post('plan', answer({ change, dry_run: true })),
        http.post(`${URL}/${change}`, async () => {
          writes += 1;
          await held;
          return HttpResponse.json(answer({ change }));
        }),
      );
      const user = renderDrawer();
      await start(user);
      await press(user, button);
      await waitFor(() => expect(writes).toBe(1));

      await user.click(
        screen.getByRole('button', { name: new RegExp(`${button}$`) }),
      );
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Close' }));
      await user.keyboard('{Escape}');
      expect(replace).not.toHaveBeenCalled();
      expect(screen.queryByText('Unsaved changes')).toBeNull();
      expect(writes).toBe(1);

      await act(async () => release());
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull(),
      );
      await user.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    },
  );
});

describe('updating and removing', () => {
  it.each([
    ['nothing', async () => {}, {}],
    [
      'a new value',
      async (user: User) => {
        await user.clear(screen.getByLabelText('limit'));
        await user.type(screen.getByLabelText('limit'), '9');
      },
      { limit: 9 },
    ],
    [
      'an emptied value',
      (user: User) => user.clear(screen.getByLabelText('limit')),
      { limit: null },
    ],
  ])(
    'sends an update only what was changed: %s',
    async (_, edit, parameters) => {
      server.use(
        as(),
        ...read(INSTALLED),
        post('plan', answer({ change: 'update', dry_run: true })),
      );
      const user = renderDrawer();
      await press(user, 'Change settings');
      await edit(user);
      await press(user, 'Check');

      await waitFor(() =>
        expect(sent).toEqual([{ change: 'update', parameters }]),
      );
    },
  );

  it('offers no update where the plan changes nothing', async () => {
    server.use(
      as(),
      ...read(INSTALLED),
      post('plan', answer({ change: 'update', changed: false })),
    );
    const user = renderDrawer();
    await press(user, 'Change settings');
    await press(user, 'Check');

    expect(
      await screen.findByText('There is nothing to change.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();
  });

  it('says what a remove leaves before and after it', async () => {
    const left = {
      change: 'remove',
      topics_left: ['linux_land'],
      objects: [{ kind: 'sources', name: 'linux', action: 'release' }],
    };
    server.use(
      as(),
      ...read(INSTALLED),
      post('plan', answer({ ...left, dry_run: true })),
      post('remove', answer({ ...left, sources_removing: ['linux'] })),
    );
    const user = renderDrawer();
    await press(user, 'Remove');

    expect(
      await screen.findByText('Stays, and is no longer part of the pack'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('To install the pack again, delete these first.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tables and their rows stay.*linux_land/),
    ).toBeInTheDocument();
    await press(user, 'Remove');

    expect(
      await screen.findByText('Kafka topics that stay: linux_land'),
    ).toBeInTheDocument();
  });

  it('shows why a remove is refused and asks again when told', async () => {
    server.use(
      as(),
      ...read(INSTALLED),
      refusal('plan', 409, 'pack_in_use', { objects: ['hunts/mine'] }),
    );
    const user = renderDrawer();
    await press(user, 'Remove');

    expect(
      await screen.findByText(
        'Change or delete hunts/mine first, then check again.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await press(user, 'Check again');
    await waitFor(() => expect(sent).toHaveLength(2));
  });
});

describe('a held review', () => {
  const PR = 'https://github.com/acme/deploy/pull/7';

  it('turns off the buttons and links to the review', async () => {
    server.use(
      as(),
      ...read({
        ...INSTALLED,
        review: { branch: 'dfe/review/x', change: 'update', url: PR },
      }),
    );
    renderDrawer();

    expect(
      await screen.findByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    expect(screen.getByText(/even if the review is closed/)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Change settings' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });

  it('is shown after a write that went to review', async () => {
    server.use(
      as(),
      ...read(INSTALLED),
      post('plan', answer({ change: 'remove', dry_run: true })),
      post(
        'remove',
        answer({ change: 'remove', review_required: true, pr_url: PR }),
        202,
      ),
    );
    const user = renderDrawer();
    await press(user, 'Remove');
    await press(user, 'Remove');

    expect(
      await screen.findByText('Endpoint detection was sent for review'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
  });
});

describe('a caller who can read and not write', () => {
  it('turns Check off once the open form loses the permission', async () => {
    server.use(as(), ...read(FRESH));
    const client = newClient();
    const user = renderDrawer(client);
    await startInstall(user);
    const check = screen.getByRole('button', { name: 'Check' });
    expect(check).toBeEnabled();

    server.use(as(['packs:read'], ['platform_viewer']));
    await act(() => useAuthStore.getState().fetchMe({ force: true }));

    await waitFor(() => expect(check).toBeDisabled());
    expect(screen.getByText(/Your role can read packs/)).toBeVisible();
  });

  it.each([
    [['packs:read'], ['platform_viewer'], 'Your role can read packs'],
    [
      ['packs:read', 'packs:write', 'account:write'],
      ['org_admin'],
      'Your account is bound to an organisation',
    ],
  ])('is offered no change: %j %j', async (permissions, roles, why) => {
    server.use(as(permissions, roles), ...read(INSTALLED));
    renderDrawer();

    expect(await screen.findByText(new RegExp(why))).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change settings' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });
});

it('lists a pack the engine sends with no organisations', async () => {
  server.use(as(), ...read({ ...FRESH, orgs: undefined }));
  renderDrawer();

  expect(await screen.findAllByText('Endpoint detection')).not.toHaveLength(0);
});

it.each([
  [true, 'Yes'],
  [false, 'No'],
  [0, '0'],
  [['a', 'b'], 'a, b'],
  [[], 'none'],
  ['', 'none'],
])('shows a setting of %j as %s', async (value, words) => {
  server.use(
    as(),
    ...read({ ...INSTALLED, parameters: [{ ...NUMBER, value }] }),
  );
  renderDrawer();

  expect(await screen.findByText(`Set to: ${words}`)).toBeInTheDocument();
});

describe('what a plan leaves out', () => {
  const LOST = /not yet loaded into its table are lost/;
  const FOLLOWS = /organisations still follow the pack/;
  const CONSOLE = /edited in the console stays as edited/;

  it.each([
    ['a removed source', 'sources', 'delete', [LOST]],
    ['an edited hunt', 'hunts', 'keep', [FOLLOWS]],
    ['an edited rule', 'rules', 'keep', []],
    ['a removed dashboard', 'console/dashboards', 'delete', [CONSOLE]],
    ['a new dashboard', 'console/dashboards', 'create', []],
  ])('says what happens to %s', async (_, kind, action, notes) => {
    server.use(
      as(),
      ...read(INSTALLED),
      post(
        'plan',
        answer({
          change: 'remove',
          dry_run: true,
          objects: [{ kind, name: 'one', action }],
        }),
      ),
    );
    const user = renderDrawer();
    await press(user, 'Remove');

    expect(await screen.findByText(/Tables and their rows stay/)).toBeVisible();
    for (const note of [LOST, FOLLOWS, CONSOLE]) {
      expect(screen.queryAllByText(note)).toHaveLength(
        notes.includes(note) ? 1 : 0,
      );
    }
  });
});

describe('a pack another person changes', () => {
  it.each([
    { what: 'its organisations', moved: { orgs: ['acme', 'beta'] } },
    { what: 'the version shipped', moved: { version: '1.3.0' } },
  ])('turns the open form off when $what changed', async ({ moved }) => {
    let later = {};
    server.use(
      as(),
      http.get(URL, () =>
        HttpResponse.json({
          ...INSTALLED,
          ...later,
          // Reads again every 10 s while a table is on its way.
          objects: [
            {
              kind: 'sources',
              name: 'linux',
              state: 'installed',
              applied: false,
            },
          ],
        }),
      ),
      ...read(INSTALLED),
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = renderDrawer();
    await press(user, 'Change settings');
    expect(await screen.findByRole('button', { name: 'Check' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Update' })).toBeDisabled();

    later = moved;
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(
      await screen.findByText(/has changed since you opened the form/),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('plans a removal again once an object it names has changed', async () => {
    let state = 'edited';
    let action = 'keep';
    server.use(
      as(),
      http.get(URL, () =>
        HttpResponse.json({
          ...INSTALLED,
          objects: [{ kind: 'sources', name: 'linux', state, applied: true }],
        }),
      ),
      ...read(INSTALLED),
      http.post(`${URL}/plan`, () =>
        HttpResponse.json(
          answer({
            change: 'remove',
            dry_run: true,
            objects: [{ kind: 'sources', name: 'linux', action }],
          }),
        ),
      ),
    );
    const user = renderDrawer();
    await press(user, 'Remove');
    const lost = /not yet loaded into its table are lost/;
    expect(await screen.findByText(/Tables and their rows stay/)).toBeVisible();
    expect(screen.queryByText(lost)).toBeNull();

    state = 'installed';
    action = 'delete';
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    focusManager.setFocused(undefined);

    expect(await screen.findByText(lost)).toBeVisible();
  });
});

describe('a pack the engine no longer ships', () => {
  it('closes its drawer once it is removed', async () => {
    server.use(
      as(),
      ...read({ ...INSTALLED, version: null }),
      post('plan', answer({ change: 'remove', dry_run: true })),
      post('remove', answer({ change: 'remove' })),
    );
    const user = renderDrawer();
    await press(user, 'Remove');
    await press(user, 'Remove');

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/packs', expect.anything()),
    );
  });
});

describe('an engine that stops answering', () => {
  it('turns off the buttons when a read fails with no write before it', async () => {
    let reads = 0;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      as(),
      http.get(URL, () => {
        reads += 1;
        return reads === 1
          ? HttpResponse.json({
              ...INSTALLED,
              objects: [
                {
                  kind: 'sources',
                  name: 'linux',
                  state: 'installed',
                  applied: false,
                },
              ],
            })
          : HttpResponse.json(problem(500, 'internal', 'engine is down'), {
              status: 500,
            });
      }),
      ...read(INSTALLED),
    );
    renderDrawer();
    const remove = await screen.findByRole('button', { name: 'Remove' });
    await waitFor(() => expect(remove).toBeEnabled());

    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(await screen.findByText('engine is down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });

  it('keeps what was read and turns off the buttons', async () => {
    let reads = 0;
    server.use(
      as(),
      http.get(URL, () => {
        reads += 1;
        return reads === 1
          ? HttpResponse.json(INSTALLED)
          : HttpResponse.json(problem(500, 'internal', 'engine is down'), {
              status: 500,
            });
      }),
      ...read(INSTALLED),
      post('plan', answer({ change: 'remove', dry_run: true })),
      post('remove', answer({ change: 'remove' })),
    );
    const user = renderDrawer();
    await press(user, 'Remove');
    await press(user, 'Remove');

    expect(await screen.findByText('engine is down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
    expect(screen.getByText(/Version 1.2.0 is installed/)).toBeVisible();
  });

  it('reads the pack again until a new source has its table', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    server.use(
      as(),
      http.get(URL, () => {
        reads += 1;
        const applied = reads > 1;
        return HttpResponse.json({
          ...INSTALLED,
          objects: [
            { kind: 'sources', name: 'linux', state: 'installed', applied },
          ],
        });
      }),
      ...read(INSTALLED),
    );
    renderDrawer();
    expect(await screen.findByText('No table yet.')).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(10_000));

    await waitFor(() => expect(screen.queryByText('No table yet.')).toBeNull());
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(reads).toBe(2);
  });
});
