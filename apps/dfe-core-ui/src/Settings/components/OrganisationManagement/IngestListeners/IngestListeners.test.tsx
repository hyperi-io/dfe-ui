import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { TIngestListener } from '@/Settings/hooks/ingestListeners/types';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { IngestListeners } from '.';

const rbac = vi.hoisted(() => ({ denied: [] as string[] }));
vi.mock('@/core/components/RbacProtected/hooks/useRbac', () => ({
  useRbac: ({ action }: { action: string }) => ({
    isAuthorized: !rbac.denied.includes(action),
    isLoading: false,
    isError: false,
  }),
}));

const { listeners, listenerOpen, listenerClose } = API_CONFIG_MOCKS.ingest;
/** Every read of the list and every write the console sent. */
const requests: string[] = [];
const sent: { dryRun: string | null; reauth: string | null }[] = [];

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.auth.reauth.post.success(),
  listeners.get.success(),
  listenerOpen.post.success(),
  listenerClose.post.success(),
);

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/v1/ingest/')) {
      requests.push(url.pathname);
    }
    if (/\/(open|close)$/.test(url.pathname)) {
      sent.push({
        dryRun: url.searchParams.get('dry_run'),
        reauth: request.headers.get('X-DFE-Reauth'),
      });
    }
  });
});
beforeEach(() => {
  rbac.denied = [];
  requests.length = 0;
  sent.length = 0;
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const draw = () => {
  const { wrapper: Wrapper } = buildTestWrapper().withReactQuery().withTheme();
  return render(
    <Wrapper>
      {/* A closing dialog only finishes, and hands focus on, with motion off. */}
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <IngestListeners />
        </App>
      </ConfigProvider>
    </Wrapper>,
  );
};

const row = async (label: string) =>
  within(await screen.findByRole('listitem', { name: `${label} listener` }));

const listener = (
  overrides: Partial<TIngestListener> = {},
): TIngestListener => ({
  name: 'http',
  token_required: true,
  credential_count: 0,
  closed_reason: null,
  ...overrides,
});

const givePassword = async (user: UserEvent) => {
  await user.click(
    await screen.findByRole('button', { name: 'Open the HTTP listener' }),
  );
  await user.type(await screen.findByLabelText('Your password'), 'pw');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
};

describe('IngestListeners', () => {
  test.each([
    ['HTTP', 'Closed', '0 ingest credentials', /rejected until it is opened/],
    ['gRPC', 'Token required', '2 ingest credentials', /needs a token/],
    ['OTLP', 'Open', '0 ingest credentials', /send no token.*adds an ingest/],
  ])('says %s is %s', async (label, state, count, why) => {
    draw();

    const listed = await row(label);
    expect(listed.getByText(state)).toBeInTheDocument();
    expect(listed.getByText(count)).toBeInTheDocument();
    expect(listed.getByText(why)).toBeInTheDocument();
    expect(
      listed.queryAllByRole('button').map((button) => button.textContent),
    ).toEqual({ HTTP: ['Open'], gRPC: [], OTLP: ['Close'] }[label]);
  });

  test('says an unreadable list cannot be read, and offers no Open', async () => {
    server.use(
      listeners.get.success({
        listeners: [
          listener({ closed_reason: 'The list cannot be read, fix the file' }),
        ],
      }),
    );
    draw();

    expect(
      await screen.findByText('The list cannot be read, fix the file'),
    ).toBeInTheDocument();
    const listed = await row('HTTP');
    expect(listed.getByText('Closed')).toBeInTheDocument();
    expect(listed.queryByText('Open')).not.toBeInTheDocument();
    expect(listed.queryByRole('button')).not.toBeInTheDocument();
  });

  test('draws nothing for a session the engine refuses the list', async () => {
    server.use(listeners.get.error({ status: 403 }));
    draw();

    await waitFor(() => expect(requests).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Ingest listeners')).not.toBeInTheDocument();
  });

  test('says when the list could not be fetched', async () => {
    server.use(listeners.get.error({ status: 500 }));
    draw();

    expect(
      await screen.findByText('Error fetching listeners'),
    ).toBeInTheDocument();
  });

  test('asks for nothing without organisation read', async () => {
    rbac.denied = ['org:read'];
    draw();

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toEqual([]);
    expect(screen.queryByText('Ingest listeners')).not.toBeInTheDocument();
  });

  test('disables Open and Close without the permission to write credentials', async () => {
    rbac.denied = ['org:ingest_credentials:write'];
    draw();

    expect(
      await screen.findByRole('button', { name: 'Open the HTTP listener' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Close the OTLP listener' }),
    ).toBeDisabled();
  });

  test('closes after the password, the dry run and a confirmation', async () => {
    const user = userEvent.setup();
    server.use(
      listeners.get.success({
        listeners: [listener({ token_required: false })],
      }),
    );
    draw();
    await user.click(
      await screen.findByRole('button', { name: 'Close the HTTP listener' }),
    );
    await user.type(await screen.findByLabelText('Your password'), 'pw');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    const confirm = await screen.findByRole('button', {
      name: 'Close listener',
    });
    expect(sent).toEqual([{ dryRun: 'true', reauth: 'reauth-grant' }]);
    expect(
      screen.getByText(/Every sender without a token is rejected/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    server.use(listeners.get.success({ listeners: [listener()] }));
    await user.click(confirm);

    expect(await screen.findByText('HTTP listener closed')).toBeInTheDocument();
    expect(sent[1]).toEqual({ dryRun: 'false', reauth: 'reauth-grant' });
    expect(
      requests.filter((path) => path.endsWith('/listeners/http/close')),
    ).toHaveLength(2);
    const listed = await row('HTTP');
    expect(await listed.findByText('Closed')).toBeInTheDocument();
    expect(
      listed.getByRole('button', { name: 'Open the HTTP listener' }),
    ).toBeInTheDocument();
  });

  const STILL_ASKS =
    'The receiver may still ask for a token until it restarts.';
  const STILL_ACCEPTS =
    'The receiver may still accept senders without a token until it restarts.';

  test.each([
    ['Open, restart needed', { token_required: false }, 'Opened', STILL_ASKS],
    ['Closed, restart needed', {}, 'Closed', STILL_ACCEPTS],
    [
      'Token required, restart needed',
      { credential_count: 1 },
      'Closed',
      STILL_ACCEPTS,
    ],
  ])(
    'says %s from the list alone, as after a reload',
    async (tag, overrides, done, meanwhile) => {
      server.use(
        listeners.get.success({
          listeners: [
            listener({
              ...overrides,
              restart_required: ['docker compose restart dfe-receiver'],
            }),
          ],
        }),
      );
      draw();

      const listed = await row('HTTP');
      expect(await listed.findByText(tag)).toBeInTheDocument();
      expect(listed.getByText(meanwhile)).toBeInTheDocument();
      expect(
        listed.getByText('docker compose restart dfe-receiver'),
      ).toBeInTheDocument();
      expect(
        listed.getByText(`${done}. These apps need a restart to read it`),
      ).toBeInTheDocument();
    },
  );

  test('opens after the password, the dry run and a confirmation', async () => {
    const user = userEvent.setup();
    draw();
    await givePassword(user);

    const confirm = await screen.findByRole('button', {
      name: 'Open listener',
    });
    expect(sent).toEqual([{ dryRun: 'true', reauth: 'reauth-grant' }]);
    expect(
      screen.getByText(/Anyone your network rules let reach this listener/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('You can close it again here.'),
    ).toBeInTheDocument();
    // Focus stays in the dialog, on the answer that writes nothing.
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.click(confirm);
    expect(await screen.findByText('HTTP listener opened')).toBeInTheDocument();
    expect(sent[1]).toEqual({ dryRun: 'false', reauth: 'reauth-grant' });
    // The list is read again once it is written.
    await waitFor(() =>
      expect(
        requests.filter((path) => path.endsWith('/listeners')),
      ).toHaveLength(2),
    );
    await waitFor(async () =>
      expect(
        await screen.findByRole('listitem', { name: 'HTTP listener' }),
      ).toHaveFocus(),
    );
  });

  test('keeps the refusal up when the row changes under it, and writes nothing', async () => {
    const user = userEvent.setup();
    draw();
    await user.click(
      await screen.findByRole('button', { name: 'Open the HTTP listener' }),
    );
    // A credential lands after the list was read, so the re-read row has no Open.
    server.use(
      listenerOpen.post.error(),
      listeners.get.success({
        listeners: [listener({ credential_count: 1 })],
      }),
    );
    await user.type(await screen.findByLabelText('Your password'), 'pw');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('1 ingest credential')).toBeInTheDocument();
    expect(
      screen.getByText(/listed by ingest credential 'edge'/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Open listener' }),
    ).not.toBeInTheDocument();
    expect(sent.map((call) => call.dryRun)).toEqual(['true']);
  });

  test('asks for the password again when the grant has expired', async () => {
    const user = userEvent.setup();
    draw();
    await givePassword(user);
    const confirm = await screen.findByRole('button', {
      name: 'Open listener',
    });
    server.use(
      listenerOpen.post.error({
        status: 403,
        body: {
          title: 'Forbidden',
          code: 'reauth_required',
          detail: 'Re-enter your password to make this change',
        },
      }),
    );
    await user.click(confirm);

    expect(await screen.findByLabelText('Your password')).toBeInTheDocument();
    expect(
      screen.getByText('Re-enter your password to make this change'),
    ).toBeInTheDocument();
  });

  test.each([
    [
      'the apps were not updated',
      { appsSyncError: 'The deploy repo is busy' },
      'Open, apps not updated',
      ['The deploy repo is busy', /Save an organisation again to retry/],
    ],
    [
      'an app needs a restart',
      { restartRequired: ['docker compose restart dfe-receiver'] },
      'Open, restart needed',
      ['docker compose restart dfe-receiver', /need a restart to read it/],
    ],
  ])(
    'does not call it plain open where %s',
    async (_case, answer, tag, shown) => {
      const user = userEvent.setup();
      draw();
      await givePassword(user);
      // The list is read again after the write, and reports the listener open.
      server.use(
        listenerOpen.post.success(answer),
        listeners.get.success({
          listeners: [listener({ token_required: false })],
        }),
      );
      await user.click(
        await screen.findByRole('button', { name: 'Open listener' }),
      );

      const listed = await row('HTTP');
      expect(await listed.findByText(tag)).toBeInTheDocument();
      expect(listed.queryByText('Open')).not.toBeInTheDocument();
      for (const text of shown) {
        expect(listed.getByText(text)).toBeInTheDocument();
      }
      expect(
        screen.queryByText('HTTP listener opened'),
      ).not.toBeInTheDocument();
    },
  );

  test('keeps the password prompt for a wrong password', async () => {
    server.use(API_CONFIG_MOCKS.auth.reauth.post.error());
    const user = userEvent.setup();
    draw();
    await givePassword(user);

    expect(await screen.findByText('Invalid password')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  test('cancelling writes nothing', async () => {
    const user = userEvent.setup();
    draw();
    await givePassword(user);
    await screen.findByRole('button', { name: 'Open listener' });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(sent.map((call) => call.dryRun)).toEqual(['true']);
    expect(screen.queryByText('HTTP listener opened')).not.toBeInTheDocument();
  });
});
