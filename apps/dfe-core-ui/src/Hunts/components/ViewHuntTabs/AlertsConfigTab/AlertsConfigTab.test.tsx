import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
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

vi.mock('next/navigation', () => ({
  usePathname: () => '/hunts',
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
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

const writes = (asked: ReturnType<typeof serve>) =>
  asked.filter((call) => call.method !== 'GET');

const show = () => {
  render(<AlertsConfigTab huntName="audit" />, { wrapper: mounted() });
  return userEvent.setup();
};

const press = async (name: string) => {
  const user = show();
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
    const asked = serve(['*'], { others: [{ ...stored, name: 'pager' }] });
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
      const user = await press('Add destination');
      const dialog = await screen.findByRole('dialog');
      const list = within(dialog).queryByRole('combobox', {
        name: 'Destination',
      });
      if (list) await user.click(list);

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
        screen.queryAllByText(/keeps notifying it until a reviewer/),
      ).toHaveLength(left);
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

      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent(`${action} ops-slack for 2 hunts?`);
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
    render(<ViewHuntDetailTabs selectedHuntName="audit" {...HUNT} />, {
      wrapper: mounted(),
    });

    expect(
      await screen.findByRole('tab', { name: 'Executions' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        screen.queryAllByRole('tab', { name: 'Alert Destinations' }),
      ).toHaveLength(tabs),
    );
  });
});
