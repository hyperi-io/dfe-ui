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

const stored = {
  name: 'ops-slack',
  description: 'On-call channel',
  enabled: true,
  url_scheme: 'slack',
};

/** Serves a signed-in user holding *permissions*, and records each call. */
const serve = (
  permissions: string[],
  { items = [stored], held = false } = {},
) => {
  const asked: { method: string; body?: unknown; hunt?: string | null }[] = [];
  let listed = items;
  server.use(
    API_CONFIG_MOCKS.auth.me.get.success({
      mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
    }),
    // The whole hunt tab strip also searches for this hunt.
    http.get(API_CONFIG_MOCKS.hunts.default.mockedUrl, () =>
      HttpResponse.json({ items: [], total_size: 0 }),
    ),
    http.get(LIST, ({ request }) => {
      asked.push({
        method: 'GET',
        hunt: new URL(request.url).searchParams.get('hunt'),
      });
      return HttpResponse.json({ items: listed, total_size: listed.length });
    }),
    http.get(ONE, () =>
      HttpResponse.json({ ...stored, url: MASK, hunt_name: 'audit' }),
    ),
    http.post(LIST, async ({ request }) => {
      const body = (await request.json()) as typeof stored;
      asked.push({ method: 'POST', body });
      if (!held) listed = [...listed, { ...stored, name: body.name }];
      return HttpResponse.json(
        { ...body, url: MASK, url_scheme: 'json' },
        {
          status: 201,
          headers: held
            ? { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR }
            : {},
        },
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
  );
  return asked;
};

const writes = (asked: ReturnType<typeof serve>) =>
  asked.filter((call) => call.method !== 'GET');

const show = () => {
  render(<AlertsConfigTab huntName="audit" />, { wrapper: mounted() });
  return userEvent.setup();
};

const openCard = async () => {
  const user = show();
  await user.click(
    await screen.findByRole('button', { name: 'Expand ops-slack' }),
  );
  return user;
};

const add = async (name: string) => {
  const user = show();
  await user.click(
    await screen.findByRole('button', { name: 'Add destination' }),
  );
  const dialog = await screen.findByRole('dialog');
  await user.type(within(dialog).getByLabelText('Name'), name);
  await user.type(within(dialog).getByLabelText('URL'), 'json://hooks.example');
  await user.click(
    within(dialog).getByRole('button', { name: 'Add destination' }),
  );
};

describe('.AlertsConfigTab', () => {
  it("lists the hunt's destinations and shows no stored URL", async () => {
    const asked = serve(['*']);
    await openCard();

    expect(asked[0]).toEqual({ method: 'GET', hunt: 'audit' });
    expect(
      await screen.findByText('slack address set, not shown'),
    ).toBeInTheDocument();
    expect(screen.queryByText(MASK)).not.toBeInTheDocument();
  });

  it('marks a switched-off destination without opening it', async () => {
    serve(['*'], {
      items: [stored, { ...stored, name: 'pager', enabled: false }],
    });
    show();

    expect(
      await screen.findByRole('button', { name: /^pager/ }),
    ).toHaveTextContent('Disabled');
    expect(
      screen.getByRole('button', { name: 'Expand ops-slack' }),
    ).not.toHaveTextContent('Disabled');
  });

  it('says so where the hunt has none', async () => {
    serve(['*'], { items: [] });
    show();

    expect(await screen.findByText('No destinations')).toBeInTheDocument();
  });

  it('gives a role that only reads them nothing to change', async () => {
    serve(['alert:read']);
    await openCard();

    expect(
      screen.getByText(/Your role can view them but not change them/),
    ).toBeInTheDocument();
    for (const name of [
      'Add destination',
      'Edit ops-slack',
      'Delete ops-slack',
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('adds a destination to the hunt, enabled and with no description', async () => {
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

  it('keeps the review link of an add held for review', async () => {
    serve(['*'], { items: [], held: true });
    await add('pager');

    const title = await screen.findByText('Adding pager is waiting for review');
    const notice = title.closest('[role="alert"]') as HTMLElement;
    expect(
      within(notice).getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', PR);
    expect(screen.queryByText('No destinations')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Destination pager added'),
    ).not.toBeInTheDocument();
  });

  it.each([
    { typed: '', sent: MASK },
    { typed: 'json://new.example', sent: 'json://new.example' },
  ])('sends $sent when the URL field holds "$typed"', async (row) => {
    const asked = serve(['*']);
    const user = await openCard();
    await user.click(screen.getByRole('button', { name: 'Edit ops-slack' }));

    const url = await screen.findByLabelText('URL');
    expect(url).toHaveValue('');
    expect(screen.getByLabelText('Name')).toBeDisabled();
    for (const label of ['Description', 'Enabled']) {
      expect(screen.getByText(label, { selector: 'label' })).not.toHaveClass(
        'ant-form-item-required',
      );
    }
    expect(screen.getByText('URL', { selector: 'label' })).toHaveClass(
      'ant-form-item-required',
    );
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

  it('deletes only once confirmed', async () => {
    const asked = serve(['*']);
    const user = await openCard();
    await user.click(screen.getByRole('button', { name: 'Delete ops-slack' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Every hunt that notifies it stops');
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
