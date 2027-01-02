import { RbacProtected } from '@/core/components/RbacProtected';
import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ViewHuntDetailTabs } from '..';
import { AlertsConfigTab } from '.';

const address = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/hunts',
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address.query),
}));

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const LIST = API_CONFIG_MOCKS.alerts.destinations.mockedUrl;
const ONE = API_CONFIG_MOCKS.alerts.destination.mockedUrl.replace(
  '{name}',
  'ops-slack',
);
const MASK = 'REDACTED';
const PR = 'https://forge.example/pr/9';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// One client a test: a new one on every render would drop what the hooks hold.
const mounted = () => {
  const { wrapper: Query } = buildTestWrapper().withReactQuery();
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <Query>
        {/* jsdom ends no transition, and a dialog closes when one ends. */}
        <ConfigProvider theme={{ token: { motion: false } }}>
          <App>{children}</App>
        </ConfigProvider>
      </Query>
    );
  };
};

const LINK = `${API_CONFIG_MOCKS.hunts.default.mockedUrl}/audit/alert-destinations/:destination`;

const stored = {
  name: 'ops-slack',
  description: 'On-call channel',
  enabled: true,
  url_scheme: 'slack',
  hunts: ['audit'],
};

/** One this hunt doesn't use. */
const pager = { ...stored, name: 'pager', hunts: [] as string[] };

type TItem = typeof stored & {
  pending_change?: 'add' | 'remove';
  review_required?: boolean;
  pr_url?: string;
};

const HELD_HEADERS = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };

/** Serves a signed-in user holding *permissions*, and records each call. */
const serve = (
  permissions: string[],
  {
    items = [stored] as TItem[],
    others = [] as TItem[],
    held = false,
    refusal = '',
  } = {},
) => {
  const asked: {
    method: string;
    body?: unknown;
    hunt?: string | null;
    destination?: unknown;
  }[] = [];
  let listed = items;
  const waiting = (item: TItem, pending_change: 'add' | 'remove') => ({
    ...item,
    pending_change,
    review_required: true,
    pr_url: PR,
  });
  server.use(
    API_CONFIG_MOCKS.auth.me.get.success({
      mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
    }),
    // The whole hunt tab strip also searches for this hunt.
    http.get(API_CONFIG_MOCKS.hunts.default.mockedUrl, () =>
      HttpResponse.json({ items: [], total_size: 0 }),
    ),
    http.get(LIST, ({ request }) => {
      const hunt = new URL(request.url).searchParams.get('hunt');
      asked.push({ method: 'GET', hunt });
      const found = hunt ? listed : [...listed, ...others];
      return HttpResponse.json({ items: found, total_size: found.length });
    }),
    http.get(ONE, () =>
      HttpResponse.json({ ...stored, url: MASK, hunt_name: 'audit' }),
    ),
    http.post(LIST, async ({ request }) => {
      const body = (await request.json()) as TItem;
      asked.push({ method: 'POST', body });
      if (refusal) {
        return HttpResponse.json(
          { title: 'Unprocessable', code: refusal, detail: 'engine words' },
          { status: 422 },
        );
      }
      const made = { ...stored, name: body.name };
      listed = [...listed, held ? waiting(made, 'add') : made];
      return HttpResponse.json(
        { ...body, url: MASK, url_scheme: 'json' },
        { status: 201, headers: held ? HELD_HEADERS : {} },
      );
    }),
    http.put(ONE, async ({ request }) => {
      asked.push({ method: 'PUT', body: await request.json() });
      return HttpResponse.json({ ...stored, url: MASK });
    }),
    http.delete(ONE, () => {
      asked.push({ method: 'DELETE' });
      listed = [];
      return new HttpResponse(null, { status: 204 });
    }),
    http.put(LINK, ({ params }) => {
      asked.push({ method: 'LINK', destination: params.destination });
      listed = [...listed, ...others];
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(LINK, ({ params }) => {
      asked.push({ method: 'UNLINK', destination: params.destination });
      listed = held ? listed.map((item) => waiting(item, 'remove')) : [];
      return new HttpResponse(null, {
        status: 204,
        headers: held ? HELD_HEADERS : {},
      });
    }),
  );
  return asked;
};

/** The dialog with this title, where another is open under it. */
const dialogSaying = async (title: string) =>
  (await screen.findAllByText(title))[0].closest(
    '[role="dialog"]',
  ) as HTMLElement;

const writes = (asked: ReturnType<typeof serve>) =>
  asked.filter((call) => call.method !== 'GET');

/** Marks that the user's permissions are in, so an absent button means something. */
const SignedIn = ({
  action = RbacProtected.rbacActions.alert_read,
}: {
  action?: Parameters<typeof useRbac>[0]['action'];
}) =>
  useRbac({ action }).isAuthorized ? <span data-testid="signed-in" /> : null;

const show = () => {
  render(
    <>
      <AlertsConfigTab huntName="audit" />
      <SignedIn />
    </>,
    { wrapper: mounted() },
  );
  return userEvent.setup();
};

const press = async (name: string) => {
  const user = show();
  await screen.findByTestId('signed-in');
  await user.click(await screen.findByRole('button', { name }));
  return user;
};

/** Opens the add dialog and fills the form for a new destination. */
const add = async (name: string) => {
  const user = await press('Add destination');
  const dialog = await screen.findByRole('dialog');
  await user.type(await within(dialog).findByLabelText('Name'), name);
  await user.type(within(dialog).getByLabelText('URL'), 'json://hooks.example');
  await user.click(
    within(dialog).getByRole('button', { name: 'Add destination' }),
  );
};

describe('.AlertsConfigTab', () => {
  it("lists the hunt's destinations and shows no stored URL", async () => {
    const asked = serve(['*']);
    await press('Expand ops-slack');

    expect(asked[0]).toEqual({ method: 'GET', hunt: 'audit' });
    expect(
      await screen.findByText('Slack, stored and hidden'),
    ).toBeInTheDocument();
    expect(screen.queryByText(MASK)).not.toBeInTheDocument();
    expect(screen.getByText(/shared by name/)).toBeInTheDocument();
  });

  it('shows the state and the actions of a closed row', async () => {
    serve(['*'], {
      items: [stored, { ...stored, name: 'pager', enabled: false }],
    });
    show();

    const rows = await screen.findAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Enabled');
    expect(rows[1]).toHaveTextContent('Disabled');
    for (const name of [
      'Edit pager',
      'Remove from this hunt: pager',
      'Delete everywhere: pager',
    ]) {
      expect(screen.getByRole('button', { name })).toBeEnabled();
    }
  });

  it('says so where the hunt has none', async () => {
    serve(['*'], { items: [] });
    show();

    expect(await screen.findByText('No destinations')).toBeInTheDocument();
  });

  it('gives a role that only reads them nothing to change', async () => {
    serve(['alert:read']);
    await press('Expand ops-slack');

    expect(
      screen.getByText(/Your role can view them but not change them/),
    ).toBeInTheDocument();
    for (const name of [
      'Add destination',
      'Edit ops-slack',
      'Remove from this hunt: ops-slack',
      'Delete everywhere: ops-slack',
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('adds a new destination to the hunt, enabled and with no description', async () => {
    const asked = serve(['*'], { items: [] });
    await add('pager');

    await waitFor(() =>
      expect(writes(asked)).toEqual([
        {
          method: 'POST',
          body: {
            name: 'pager',
            url: 'json://hooks.example',
            description: '',
            enabled: true,
            hunt_name: 'audit',
            url_scheme: '',
          },
        },
      ]),
    );
    expect(
      await screen.findByText('Destination pager added'),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Expand pager' }),
    ).toBeInTheDocument();
  });

  it('adds an existing destination the hunt does not use yet', async () => {
    const asked = serve(['*'], { others: [pager] });
    const user = await press('Add destination');
    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('combobox', { name: 'Destination' }),
    );
    await user.click(await screen.findByTitle('pager'));
    await user.click(
      within(dialog).getByRole('button', { name: 'Add to this hunt' }),
    );

    await waitFor(() =>
      expect(writes(asked)).toEqual([{ method: 'LINK', destination: 'pager' }]),
    );
    expect(
      await screen.findByRole('button', { name: 'Expand pager' }),
    ).toBeInTheDocument();
  });

  it.each([
    {
      role: 'can make one',
      permissions: ['*'],
      shown: () => screen.findByLabelText('URL'),
    },
    {
      role: 'can only link one',
      permissions: ['alert:read', 'hunt:write'],
      shown: () => screen.findByText('No other destination to add.'),
    },
  ])(
    'offers no empty list to a role that $role',
    async ({ permissions, shown }) => {
      serve(permissions);
      server.use(
        http.get(LIST, async ({ request }) => {
          if (!new URL(request.url).searchParams.has('hunt')) await delay(50);
          return HttpResponse.json({ items: [stored], total_size: 1 });
        }),
      );
      const user = await press('Add destination');
      const dialog = await screen.findByRole('dialog');
      if (!permissions.includes('*')) {
        await user.click(
          await within(dialog).findByRole('combobox', { name: 'Destination' }),
        );
      }

      expect(await shown()).toBeInTheDocument();
      expect(
        within(dialog).queryByRole('radio', {
          name: 'Use an existing destination',
        }),
      ).not.toBeInTheDocument();
    },
  );

  it('shows an add held for review on its row, and says it once', async () => {
    serve(['*'], { items: [], held: true });
    await add('pager');

    const link = await screen.findByRole('link', {
      name: 'Open the review request',
    });
    expect(link).toHaveAttribute('href', PR);
    expect(screen.getByText('Waiting for review')).toBeInTheDocument();
    expect(screen.getAllByText(/once a reviewer accepts/)).toHaveLength(1);
    expect(
      screen.queryByText('Destination pager added'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove from this hunt: pager' }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { held: false, left: 0 },
    { held: true, left: 1 },
  ])(
    'takes a destination off this hunt once confirmed, held: $held',
    async ({ held, left }) => {
      const asked = serve(['*'], { held });
      const user = await press('Remove from this hunt: ops-slack');
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('The destination stays');
      expect(writes(asked)).toEqual([]);

      await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

      await waitFor(() =>
        expect(writes(asked)).toEqual([
          { method: 'UNLINK', destination: 'ops-slack' },
        ]),
      );
      await waitFor(() =>
        expect(screen.queryAllByRole('listitem')).toHaveLength(left),
      );
      expect(
        screen.queryAllByText(/stays on this hunt until a reviewer/),
      ).toHaveLength(left);

      // Accepted, so neither its row nor a note is left.
      list([]);
      await refocus();
      expect(await screen.findByText('No destinations')).toBeInTheDocument();
      expect(
        screen.queryByText(/stays on this hunt until a reviewer/),
      ).not.toBeInTheDocument();
    },
  );

  it('keeps one deleted while its removal waits, with nothing to press', async () => {
    serve(['*'], {
      items: [
        {
          ...stored,
          url_scheme: '',
          enabled: false,
          pending_change: 'remove',
          review_required: true,
          pr_url: PR,
        },
      ],
    });
    show();

    expect(await screen.findByText('Deleted')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    expect(
      screen.queryByRole('button', { name: /ops-slack/ }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { typed: '', sent: MASK },
    { typed: 'json://new.example', sent: 'json://new.example' },
  ])('sends $sent when the URL field holds "$typed"', async (row) => {
    const asked = serve(['*']);
    const user = await press('Edit ops-slack');

    const url = await screen.findByLabelText('URL');
    expect(url).toHaveValue('');
    expect(screen.getByLabelText('Name')).toBeDisabled();
    for (const label of ['URL', 'Description', 'Enabled']) {
      expect(screen.getByText(label, { selector: 'label' })).not.toHaveClass(
        'ant-form-item-required',
      );
    }
    expect(
      screen.getByText(/Leave empty to keep the stored URL/),
    ).toBeInTheDocument();
    if (row.typed) await user.type(url, row.typed);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(writes(asked)).toEqual([
        {
          method: 'PUT',
          body: {
            name: 'ops-slack',
            url: row.sent,
            description: 'On-call channel',
            enabled: true,
            url_scheme: '',
          },
        },
      ]),
    );
  });

  it('leaves the edit form on Cancel and writes nothing', async () => {
    const asked = serve(['*']);
    const user = await press('Edit ops-slack');

    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('URL')).not.toBeInTheDocument();
    expect(writes(asked)).toEqual([]);
  });

  it.each([
    { disable: false, action: 'Save' },
    { disable: true, action: 'Disable' },
  ])(
    'asks before it can $action a destination other hunts use',
    async ({ disable, action }) => {
      const asked = serve(['*'], {
        items: [{ ...stored, hunts: ['audit', 'logins'] }],
      });
      const user = await press('Edit ops-slack');
      await screen.findByLabelText('URL');
      if (disable) await user.click(screen.getByRole('switch'));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const dialog = await dialogSaying(`${action} ops-slack for 2 hunts?`);
      expect(dialog).toHaveTextContent('audit, logins');
      expect(writes(asked)).toEqual([]);
      await user.click(within(dialog).getByRole('button', { name: action }));

      await waitFor(() => expect(writes(asked)).toHaveLength(1));
    },
  );

  it.each([
    {
      code: 'unsupported_url_scheme',
      words: /doesn't start with a supported service/,
    },
    { code: 'host_blocked', words: /points at the server itself/ },
  ])('says $code at the URL field in plain words', async ({ code, words }) => {
    serve(['*'], { items: [], refusal: code });
    await add('pager');

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.queryByText('engine words')).not.toBeInTheDocument();
  });

  it('deletes everywhere only once confirmed, naming the hunts', async () => {
    const asked = serve(['*'], {
      items: [{ ...stored, hunts: ['audit', 'logins'] }],
    });
    const user = await press('Delete everywhere: ops-slack');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('2 hunts use it: audit, logins');
    expect(writes(asked)).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(writes(asked)).toEqual([{ method: 'DELETE' }]));
    expect(await screen.findByText('No destinations')).toBeInTheDocument();
  });
});

/** An engine refusal, or a fault, with words of its own. */
const failing = (status = 500) =>
  HttpResponse.json(
    { title: 'Failed', detail: 'engine down', code: 'broken' },
    { status },
  );

/** Holds a response back until opened. */
const gate = () => {
  let open = () => {};
  const shut = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { shut, open };
};

/** Answers the destination list from now on: one hunt's, and every one. */
const list = (of: TItem[], every: TItem[] = of) =>
  server.use(
    http.get(LIST, ({ request }) => {
      const found = new URL(request.url).searchParams.has('hunt') ? of : every;
      return HttpResponse.json({ items: found, total_size: found.length });
    }),
  );

/** What coming back to the browser tab does to every read on screen. */
const refocus = async () => {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  focusManager.setFocused(undefined);
};

type TUser = ReturnType<typeof userEvent.setup>;

const openAdd = async () => {
  const user = await press('Add destination');
  return { user, dialog: await screen.findByRole('dialog') };
};

const DISCARD = 'You have unsaved changes. Leave anyway?';

const fillNew = async (user: TUser, dialog: HTMLElement) => {
  await user.type(await within(dialog).findByLabelText('Name'), 'typed');
  await user.type(within(dialog).getByLabelText('URL'), 'json://a.example');
  await user.click(
    within(dialog).getByRole('button', { name: 'Add destination' }),
  );
};

const choose = async (user: TUser, dialog: HTMLElement) => {
  await user.click(
    await within(dialog).findByRole('combobox', { name: 'Destination' }),
  );
  await user.click(await screen.findByTitle('pager'));
};

const confirmIn = async (user: TUser, dialog: HTMLElement, name: string) => {
  const button = within(dialog).getByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
};

describe('.AlertsConfigTab when something goes wrong', () => {
  it('keeps the list and the open form when a refresh fails', async () => {
    serve(['*']);
    const user = await press('Edit ops-slack');
    await user.type(await screen.findByLabelText('URL'), 'json://typed');
    server.use(http.get(LIST, () => failing()));
    await refocus();

    expect(
      await screen.findByText("This list couldn't be brought up to date"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('URL')).toHaveValue('json://typed');
    for (const name of [
      'Add destination',
      'Edit ops-slack',
      'Remove from this hunt: ops-slack',
      'Delete everywhere: ops-slack',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }

    list([stored]);
    for (const retry of screen.getAllByRole('button', { name: 'Try again' })) {
      await user.click(retry);
    }
    await waitFor(() =>
      expect(
        screen.queryByText("This list couldn't be brought up to date"),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps the add form it opened on when another appears', async () => {
    serve(['*']);
    const { user, dialog } = await openAdd();
    await user.type(await within(dialog).findByLabelText('Name'), 'typed');
    list([stored], [stored, pager]);
    await refocus();

    expect(
      await within(dialog).findByRole('radio', {
        name: 'Use an existing destination',
      }),
    ).not.toBeChecked();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('typed');
  });

  it('says a failed read is one, not that there is nothing to add', async () => {
    serve(['alert:read', 'hunt:write']);
    server.use(
      http.get(LIST, ({ request }) =>
        new URL(request.url).searchParams.has('hunt')
          ? HttpResponse.json({ items: [stored], total_size: 1 })
          : failing(),
      ),
    );
    const { user, dialog } = await openAdd();

    expect(await within(dialog).findByText('engine down')).toBeInTheDocument();
    expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument();

    list([stored], [stored, pager]);
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(
      await within(dialog).findByRole('combobox', { name: 'Destination' }),
    ).toBeInTheDocument();
  });

  it('offers none the hunt uses on a page not yet loaded', async () => {
    serve(['*']);
    list([stored], [stored, { ...stored, name: 'far' }, pager]);
    const { user, dialog } = await openAdd();
    await user.click(
      await within(dialog).findByRole('combobox', { name: 'Destination' }),
    );

    expect(await screen.findByTitle('pager')).toBeInTheDocument();
    expect(screen.queryByTitle('far')).not.toBeInTheDocument();
  });

  it.each(['Cancel', 'Close', 'Escape'])(
    'asks before %s throws away a new destination',
    async (way) => {
      serve(['*']);
      const { user, dialog } = await openAdd();
      await user.type(await within(dialog).findByLabelText('Name'), 'typed');
      const click = (name: string) =>
        user.click(within(dialog).getByRole('button', { name }));

      await (way === 'Escape'
        ? user.type(within(dialog).getByLabelText('Name'), '{Escape}')
        : click(way));
      expect(await screen.findByText(DISCARD)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Keep editing' }));
      expect(within(dialog).getByLabelText('Name')).toHaveValue('typed');

      // Every dialog has one id in a test, so closing the question ends Escape for both.
      await click(way === 'Escape' ? 'Close' : way);
      await user.click(await screen.findByRole('button', { name: 'Discard' }));
      await waitFor(() =>
        expect(screen.queryByLabelText('Name')).not.toBeInTheDocument(),
      );
    },
  );

  it('asks before the other way of adding throws away what was typed', async () => {
    serve(['*'], { others: [pager] });
    const { user, dialog } = await openAdd();
    await user.click(
      await within(dialog).findByRole('radio', { name: 'Make a new one' }),
    );
    await user.type(within(dialog).getByLabelText('Name'), 'typed');
    await user.click(
      within(dialog).getByRole('radio', {
        name: 'Use an existing destination',
      }),
    );

    expect(await screen.findByText(DISCARD)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('typed');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() =>
      expect(within(dialog).queryByLabelText('Name')).not.toBeInTheDocument(),
    );
  });

  it.each(['Cancel', 'Close'])(
    'asks before "%s" throws away an edit',
    async (name) => {
      serve(['*']);
      const user = await press('Edit ops-slack');
      await user.type(await screen.findByLabelText('URL'), 'json://typed');

      await user.click(screen.getByRole('button', { name }));
      expect(await screen.findByText(DISCARD)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Keep editing' }));
      expect(screen.getByLabelText('URL')).toHaveValue('json://typed');

      await user.click(screen.getByRole('button', { name }));
      await user.click(await screen.findByRole('button', { name: 'Discard' }));
      await waitFor(() =>
        expect(screen.queryByLabelText('URL')).not.toBeInTheDocument(),
      );
    },
  );

  it.each([
    {
      write: 'an add',
      opener: 'Add destination',
      others: [] as TItem[],
      refuse: (shut: Promise<void>) =>
        http.post(LIST, async () => {
          await shut;
          return failing(422);
        }),
      send: fillNew,
    },
    {
      write: 'a link',
      opener: 'Add destination',
      others: [pager] as TItem[],
      refuse: (shut: Promise<void>) =>
        http.put(LINK, async () => {
          await shut;
          return failing(422);
        }),
      send: async (user: TUser, dialog: HTMLElement) => {
        await choose(user, dialog);
        await confirmIn(user, dialog, 'Add to this hunt');
      },
    },
    {
      write: 'a removal',
      opener: 'Remove from this hunt: ops-slack',
      others: [] as TItem[],
      refuse: (shut: Promise<void>) =>
        http.delete(LINK, async () => {
          await shut;
          return failing(422);
        }),
      send: (user: TUser, dialog: HTMLElement) =>
        confirmIn(user, dialog, 'Remove'),
    },
    {
      write: 'a delete',
      opener: 'Delete everywhere: ops-slack',
      others: [] as TItem[],
      refuse: (shut: Promise<void>) =>
        http.delete(ONE, async () => {
          await shut;
          return failing(422);
        }),
      send: (user: TUser, dialog: HTMLElement) =>
        confirmIn(user, dialog, 'Delete'),
    },
  ])(
    'stays open while $write runs, and shows its refusal',
    async ({ opener, others, refuse, send }) => {
      serve(['*'], { others });
      const { shut, open } = gate();
      server.use(refuse(shut));
      const user = await press(opener);
      const dialog = await screen.findByRole('dialog');
      await send(user, dialog);

      await user.keyboard('{Escape}');
      await user.click(within(dialog).getByRole('button', { name: 'Close' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.queryByText(DISCARD)).not.toBeInTheDocument();

      open();
      expect(await within(dialog).findByText('engine down')).toBeVisible();
    },
  );

  it.each([
    {
      opener: 'Remove from this hunt: ops-slack',
      action: 'Remove',
      url: LINK,
    },
    { opener: 'Delete everywhere: ops-slack', action: 'Delete', url: ONE },
  ])(
    'forgets an old refusal when "$action" opens again',
    async ({ opener, action, url }) => {
      serve(['*']);
      server.use(http.delete(url, () => failing(403)));
      const user = await press(opener);
      let dialog = await screen.findByRole('dialog');
      await confirmIn(user, dialog, action);
      await within(dialog).findByText('engine down');

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      await user.click(screen.getByRole('button', { name: opener }));
      dialog = await screen.findByRole('dialog');
      expect(within(dialog).queryByText('engine down')).not.toBeInTheDocument();
    },
  );
});

describe('.AlertsConfigTab before a shared destination is changed', () => {
  const shared = { ...stored, hunts: ['audit', 'logins'] };

  /** The row's button, pressed after the hunts using the destination changed. */
  const openAfterSharing = async (name: string) => {
    const user = show();
    await screen.findByTestId('signed-in');
    const opener = await screen.findByRole('button', { name });
    list([shared]);
    await user.click(opener);
    return user;
  };

  it('names the hunts as they are when delete opens', async () => {
    serve(['*']);
    await openAfterSharing('Delete everywhere: ops-slack');
    const dialog = await screen.findByRole('dialog');

    expect(
      await within(dialog).findByText(/2 hunts use it: audit, logins/),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Its stored URL is deleted for good.');
  });

  it('asks about the hunts as they are when edit opens', async () => {
    const asked = serve(['*']);
    const user = await openAfterSharing('Edit ops-slack');
    await screen.findByLabelText('URL');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await dialogSaying('Save ops-slack for 2 hunts?'),
    ).toBeInTheDocument();
    expect(writes(asked)).toEqual([]);
  });

  it('opens an edit with the settings stored now, not those on the row', async () => {
    serve(['*']);
    const user = show();
    await screen.findByTestId('signed-in');
    const edit = await screen.findByRole('button', { name: 'Edit ops-slack' });
    list([{ ...stored, enabled: false, description: 'Paused' }]);
    await user.click(edit);

    expect(await screen.findByLabelText('Description')).toHaveValue('Paused');
    expect(screen.getByRole('switch')).not.toBeChecked();
  });

  it.each([
    {
      found: 'it was disabled meanwhile',
      answer: () => list([{ ...stored, enabled: false }]),
      words: 'This destination changed while the form was open',
    },
    {
      found: 'it cannot be checked',
      answer: () => server.use(http.get(LIST, () => failing())),
      words: 'engine down',
    },
  ])('saves nothing where $found', async ({ answer, words }) => {
    const asked = serve(['*']);
    const user = await press('Edit ops-slack');
    await user.type(await screen.findByLabelText('Description'), ' typed');
    answer();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(writes(asked)).toEqual([]);
  });

  it('stays open while the check before a save runs', async () => {
    const asked = serve(['*']);
    const user = await press('Edit ops-slack');
    const description = await screen.findByLabelText('Description');
    await user.type(description, ' at night');
    const { shut, open } = gate();
    server.use(
      http.get(LIST, async () => {
        await shut;
        return HttpResponse.json({ items: [stored], total_size: 1 });
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(description).toBeDisabled());

    await user.keyboard('{Escape}');
    expect(screen.queryByText(DISCARD)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    open();
    await waitFor(() => expect(writes(asked)).toHaveLength(1));
  });

  it('keeps the form locked while its save runs', async () => {
    serve(['*']);
    const { shut, open } = gate();
    server.use(
      http.put(ONE, async () => {
        await shut;
        return failing(422);
      }),
    );
    const user = await press('Edit ops-slack');
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Description')).toBeDisabled(),
    );
    open();
  });

  it('says a held add is waiting where its row is on no loaded page', async () => {
    serve(['*'], { items: [] });
    server.use(
      http.post(LIST, () =>
        HttpResponse.json(
          { ...stored, name: 'pager', url: MASK },
          { status: 201, headers: HELD_HEADERS },
        ),
      ),
    );
    await add('pager');

    expect(
      await screen.findByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
  });

  it('does not delete one whose removal is all that is left of it', async () => {
    serve(['*']);
    const user = show();
    await screen.findByTestId('signed-in');
    const remove = await screen.findByRole('button', {
      name: 'Delete everywhere: ops-slack',
    });
    server.use(
      http.get(LIST, ({ request }) => {
        const hunt = new URL(request.url).searchParams.get('hunt');
        const items = hunt ? [{ name: 'ops-slack' }] : [];
        return HttpResponse.json({ items, total_size: items.length });
      }),
    );
    await user.click(remove);

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText('ops-slack is no longer stored'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Delete' }),
    ).toBeDisabled();
  });

  it('names the other hunts of one this hunt has dropped since', async () => {
    serve(['*']);
    const user = show();
    const remove = await screen.findByRole('button', {
      name: 'Delete everywhere: ops-slack',
    });
    serve(['*'], { items: [], others: [{ ...stored, hunts: ['logins'] }] });
    await user.click(remove);

    expect(
      await within(await screen.findByRole('dialog')).findByText(/logins/),
    ).toBeInTheDocument();
  });

  it('does not delete one that is gone already', async () => {
    serve(['*']);
    const user = show();
    const remove = await screen.findByRole('button', {
      name: 'Delete everywhere: ops-slack',
    });
    serve(['*'], { items: [] });
    await user.click(remove);
    const dialog = await screen.findByRole('dialog');

    expect(
      await within(dialog).findByText(/ops-slack is no longer stored/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Delete' }),
    ).toBeDisabled();
  });

  it('counts a hunt whose add waits for review', async () => {
    serve(['*'], {
      items: [{ ...stored, hunts: [], pending_change: 'add' }],
    });
    await press('Delete everywhere: ops-slack');
    const dialog = await screen.findByRole('dialog');

    expect(
      await within(dialog).findByText(/waiting for review adds it to audit/),
    ).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('No hunt uses it.');
  });

  it('does not delete while it cannot tell who uses it', async () => {
    serve(['*']);
    const user = show();
    await screen.findByTestId('signed-in');
    const opener = await screen.findByRole('button', {
      name: 'Delete everywhere: ops-slack',
    });
    server.use(http.get(LIST, () => failing()));
    await user.click(opener);
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByText('engine down')).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Delete' }),
    ).toBeDisabled();
  });
});

describe('.AlertsConfigTab for each role and reader', () => {
  it('does not tell a role that can delete it can change nothing', async () => {
    serve(['alert:read', 'alert:delete']);
    show();
    await screen.findByTestId('signed-in');

    expect(
      await screen.findByRole('button', {
        name: 'Delete everywhere: ops-slack',
      }),
    ).toBeEnabled();
    expect(screen.queryByText(/not change them/)).not.toBeInTheDocument();
  });

  it('says a held add was deleted, by the name left of it', async () => {
    serve(['*'], {
      items: [{ ...stored, url_scheme: '', hunts: [], pending_change: 'add' }],
    });
    show();

    expect(await screen.findByText('Deleted')).toBeInTheDocument();
    expect(screen.getByText(/would still add its name/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /ops-slack/ }),
    ).not.toBeInTheDocument();
  });

  const heldResponse = (items: TItem[]) => {
    list(items);
    return new HttpResponse(null, { status: 204, headers: HELD_HEADERS });
  };

  it.each([
    {
      write: 'link',
      opener: 'Add destination',
      items: [] as TItem[],
      others: [pager] as TItem[],
      handler: () =>
        http.put(LINK, () =>
          heldResponse([{ ...pager, pending_change: 'add' }]),
        ),
      send: async (user: TUser, dialog: HTMLElement) => {
        await choose(user, dialog);
        await confirmIn(user, dialog, 'Add to this hunt');
      },
      name: 'pager',
    },
    {
      write: 'removal',
      opener: 'Remove from this hunt: ops-slack',
      items: [stored] as TItem[],
      others: [] as TItem[],
      handler: () =>
        http.delete(LINK, () =>
          heldResponse([{ ...stored, pending_change: 'remove' }]),
        ),
      send: (user: TUser, dialog: HTMLElement) =>
        confirmIn(user, dialog, 'Remove'),
      name: 'ops-slack',
    },
    {
      write: 'delete',
      opener: 'Delete everywhere: ops-slack',
      items: [stored] as TItem[],
      others: [] as TItem[],
      handler: () =>
        http.delete(ONE, () =>
          heldResponse([
            { ...stored, url_scheme: '', pending_change: 'remove' },
          ]),
        ),
      send: (user: TUser, dialog: HTMLElement) =>
        confirmIn(user, dialog, 'Delete'),
      name: 'ops-slack',
    },
  ])(
    'announces a held $write and reports nothing done',
    async ({ opener, items, others, handler, send, name }) => {
      serve(['*'], { items, others });
      server.use(handler());
      const user = await press(opener);
      await send(user, await screen.findByRole('dialog'));

      expect(
        await screen.findByText(`${name} is waiting for review`),
      ).toHaveAttribute('role', 'status');
      expect(
        screen.queryByText(/^(Destination .* (added|deleted)|Removed )/),
      ).not.toBeInTheDocument();
    },
  );

  it('promises a disabled destination no notification', async () => {
    serve(['*'], {
      items: [{ ...stored, enabled: false, pending_change: 'remove' }],
    });
    show();

    expect(
      await screen.findByText(/stays on this hunt until a reviewer/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/keeps notifying/)).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(
        screen.getByRole('button', { name: 'Delete everywhere: ops-slack' }),
      );
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/1 hunt uses it: audit/),
    ).not.toHaveTextContent('stop straight away');
  });

  it.each(['Cancel', 'Save'])(
    'puts focus back on Edit after %s',
    async (by) => {
      serve(['*']);
      const user = await press('Edit ops-slack');
      const edit = screen.getByRole('button', { name: 'Edit ops-slack' });
      expect(edit).toHaveFocus();

      await screen.findByLabelText('URL');
      await user.click(screen.getByRole('button', { name: by }));

      await waitFor(() => expect(edit).toHaveFocus());
    },
  );

  it('gives the add form and an edit of "new" their own ids', async () => {
    const named = { ...stored, name: 'new' };
    serve(['*'], { items: [named] });
    server.use(
      http.get(ONE.replace('ops-slack', 'new'), () =>
        HttpResponse.json({ ...named, url: MASK }),
      ),
    );
    const user = await press('Edit new');
    await screen.findByLabelText('URL');
    await user.click(screen.getByRole('button', { name: 'Add destination' }));
    const dialog = await dialogSaying('Add alert destination');
    await within(dialog).findByLabelText('URL');

    const ids = [...document.querySelectorAll('input[id]')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each([
    { opener: 'Add destination', words: 'Loading destinations' },
    { opener: 'Edit ops-slack', words: 'Loading the destination' },
  ])('announces "$words"', async ({ opener, words }) => {
    serve(['*']);
    const user = show();
    await screen.findByTestId('signed-in');
    const button = await screen.findByRole('button', { name: opener });
    const { shut } = gate();
    const held = async () => {
      await shut;
      return failing();
    };
    server.use(http.get(LIST, held), http.get(ONE, held));
    await user.click(button);

    expect(await screen.findByText(words)).toHaveAttribute('role', 'status');
  });
});

const HUNT: THuntDetailResponse = {
  name: 'audit',
  display_name: 'Audit',
  cron: '*/5 * * * *',
  log_buffer: 60,
  customers: [],
  rules: [],
  enabled: true,
  auto_disabled_reason: '',
  error: '',
};

describe('the hunt tab for destinations', () => {
  it.each([
    { permissions: ['hunt:read', 'alert:read'], tabs: 1 },
    { permissions: ['hunt:read'], tabs: 0 },
  ])('shows $tabs tab holding $permissions', async ({ permissions, tabs }) => {
    serve(permissions);
    render(
      <>
        <ViewHuntDetailTabs selectedHuntName="audit" {...HUNT} />
        <SignedIn action={RbacProtected.rbacActions.hunt_read} />
      </>,
      { wrapper: mounted() },
    );

    expect(
      await screen.findByRole('tab', { name: 'Executions' }),
    ).toBeVisible();
    await screen.findByTestId('signed-in');
    expect(
      screen.queryAllByRole('tab', { name: 'Alert Destinations' }),
    ).toHaveLength(tabs);
  });
});

describe('a destination read that has not answered', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('shows an edit opened offline as loading', async () => {
    serve(['*']);
    const user = show();
    const edit = await screen.findByRole('button', { name: 'Edit ops-slack' });

    onlineManager.setOnline(false);
    await user.click(edit);

    expect(
      await screen.findByText('Loading the destination'),
    ).toBeInTheDocument();
    onlineManager.setOnline(true);
  });

  it('claims no empty list while the browser holds the read back', async () => {
    serve(['*']);
    onlineManager.setOnline(false);
    show();

    expect(
      await screen.findByText('Loading alert destinations'),
    ).toBeInTheDocument();
    expect(screen.queryByText('No destinations')).not.toBeInTheDocument();
  });
});

describe('a link to the destinations tab', () => {
  afterEach(() => {
    address.query = '';
  });

  it('opens the configuration for a role that cannot read alerts', async () => {
    serve(['hunt:read']);
    address.query = 'tab=alerts';
    render(
      <>
        <ViewHuntDetailTabs selectedHuntName="audit" {...HUNT} />
        <SignedIn action={RbacProtected.rbacActions.hunt_read} />
      </>,
      { wrapper: mounted() },
    );
    await screen.findByTestId('signed-in');

    expect(
      screen.getByRole('tab', { name: 'Configuration Details' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('File Pathname:')).toBeVisible();
  });
});

describe('.AlertsConfigTab when another person changes the destinations', () => {
  it('reads again at the Delete click and deletes nothing that changed', async () => {
    const asked = serve(['*']);
    const user = await press('Delete everywhere: ops-slack');
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Delete' });
    await waitFor(() => expect(confirm).toBeEnabled());

    list([{ ...stored, hunts: ['audit', 'payroll'] }]);
    await user.click(confirm);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'changed while the dialog was open',
    );
    expect(writes(asked)).toEqual([]);
  });

  it('drops the waiting note once the added destination is accepted', async () => {
    serve(['*'], { items: [] });
    // Held, and no read lists the row as waiting before it is accepted.
    server.use(
      http.post(LIST, () =>
        HttpResponse.json(
          { ...stored, name: 'pager', url: MASK },
          { status: 201, headers: HELD_HEADERS },
        ),
      ),
    );
    await add('pager');
    expect(
      await screen.findByText(/once a reviewer accepts/),
    ).toBeInTheDocument();

    list([{ ...stored, name: 'pager' }]);
    await refocus();

    await waitFor(() =>
      expect(screen.queryByText(/once a reviewer accepts/)).toBeNull(),
    );
  });

  it('keeps a typed-in edit when the destination is gone, unsaveable', async () => {
    serve(['*']);
    const user = await press('Edit ops-slack');
    await user.type(await screen.findByLabelText('URL'), 'json://typed');

    list([]);
    await refocus();

    expect(
      await screen.findByText('ops-slack is no longer stored'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('URL')).toHaveValue('json://typed');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('shows a failed read of the open destination and blocks the save', async () => {
    serve(['*']);
    const user = await press('Edit ops-slack');
    await user.type(await screen.findByLabelText('URL'), 'json://typed');

    server.use(http.get(ONE, () => failing()));
    await refocus();

    expect(await screen.findByText('engine down')).toBeInTheDocument();
    expect(screen.getByLabelText('URL')).toHaveValue('json://typed');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it.each([
    { open: 'Edit ops-slack', submit: 'Save', kept: ['hunt:write'] },
    {
      open: 'Add destination',
      submit: 'Add destination',
      kept: ['hunt:write'],
    },
    { open: 'Edit ops-slack', submit: 'Save', kept: [] },
    { open: 'Add destination', submit: 'Add destination', kept: [] },
  ])(
    'blocks $submit for a role left with $kept, keeping what is typed',
    async ({ open, submit, kept }) => {
      serve(['*']);
      const user = await press(open);
      const dialog = await screen.findByRole('dialog');
      await user.type(
        await within(dialog).findByLabelText('URL'),
        'json://typed',
      );

      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: {
            ...ADMIN_MOCKED_RESPONSE,
            permissions: ['alert:read', 'hunt:read', ...kept],
          },
        }),
      );
      await act(() => useAuthStore.getState().fetchMe({ force: true }));

      expect(dialog).toBeInTheDocument();
      expect(within(dialog).getByLabelText('URL')).toHaveValue('json://typed');
      expect(
        within(dialog).getByRole('button', { name: submit }),
      ).toBeDisabled();
    },
  );

  it.each([
    { typed: '', review: 'accepted', after: [], dialogs: 0, rows: 0 },
    { typed: '', review: 'rejected', after: [stored], dialogs: 0, rows: 1 },
    {
      typed: 'json://typed',
      review: 'accepted',
      after: [],
      dialogs: 1,
      rows: 1,
    },
  ])(
    'ends an edit on a delete unless "$typed" is typed, the delete then $review',
    async ({ typed, after, dialogs, rows }) => {
      serve(['*']);
      const user = await press('Edit ops-slack');
      const url = await screen.findByLabelText('URL');
      if (typed) await user.type(url, typed);

      list([
        {
          ...stored,
          url_scheme: '',
          pending_change: 'remove',
          review_required: true,
          pr_url: PR,
        },
      ]);
      await refocus();
      await screen.findByText('Deleted');
      await waitFor(() =>
        expect(screen.queryAllByRole('dialog')).toHaveLength(dialogs),
      );
      if (typed) expect(screen.getByLabelText('URL')).toHaveValue(typed);

      list(after);
      await refocus();
      await waitFor(() => expect(screen.queryByText('Deleted')).toBeNull());

      expect(screen.queryAllByRole('dialog')).toHaveLength(dialogs);
      // The form lists its own URL examples.
      const listed = screen
        .queryAllByRole('listitem', { hidden: true })
        .filter((item) => !item.closest('[role="dialog"]'));
      expect(listed).toHaveLength(rows);
      if (typed) expect(screen.getByLabelText('URL')).toHaveValue(typed);
    },
  );
});
