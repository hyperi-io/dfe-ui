import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  TIngestListener,
  TListenerCredential,
} from '@/Settings/hooks/ingestListeners/types';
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
const sent: { path: string; reauth: string | null }[] = [];

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.auth.reauth.post.success(),
  API_CONFIG_MOCKS.system.organisation.get.success(),
  API_CONFIG_MOCKS.orgs.default.get.success({
    mockedResponse: {
      items: [
        {
          name: 'acme',
          display_name: 'Acme Pty Ltd',
          org_ids: ['acme'],
          enabled: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total_size: 1,
      next_page_token: null,
    },
  }),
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
        path: `${url.pathname.split('/').slice(-2).join('/')}${url.search}`,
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
  credentials: [],
  closed_reason: null,
  ...overrides,
});

const covered = (...held: TListenerCredential[]): Partial<TIngestListener> => ({
  credential_count: held.length,
  credentials: held,
});

const EDGE: TListenerCredential = {
  org: 'acme',
  name: 'edge',
  listeners: ['http', 'otlp'],
};
const AGENTS: TListenerCredential = {
  org: 'acme',
  name: 'agents',
  listeners: ['http'],
};

/** Opens a dialog from its button, gives the password and presses the red button. */
const confirm = async (user: UserEvent, button: string, write: string) => {
  await user.click(await screen.findByRole('button', { name: button }));
  await user.type(await screen.findByLabelText('Your password'), 'pw');
  await user.click(screen.getByRole('button', { name: write }));
};

const openHttp = (user: UserEvent) =>
  confirm(user, 'Open the HTTP listener', 'Open listener');
const closeHttp = (user: UserEvent) =>
  confirm(user, 'Close the HTTP listener', 'Close listener');

const open = () => listener({ token_required: false });

describe('IngestListeners', () => {
  test.each([
    ['HTTP', 'Closed', '0 ingest credentials', /rejected until it is opened/],
    [
      'gRPC',
      'Token required',
      '2 ingest credentials',
      /for this listener\. To open it, first remove gRPC from its 2 credentials\./,
    ],
    [
      'OTLP',
      'Open',
      '0 ingest credentials',
      /Anyone who can reach it can send/,
    ],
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

  test.each([
    [
      'its one credential covers nothing else',
      [AGENTS],
      'first delete its credential, which covers nothing else.',
    ],
    [
      'every credential covers nothing else',
      [AGENTS, { ...AGENTS, name: 'more' }],
      'first delete its 2 credentials, which cover nothing else.',
    ],
    [
      'one credential covers more',
      [EDGE],
      'first remove HTTP from its credential.',
    ],
    [
      'one of two covers nothing else',
      [EDGE, AGENTS],
      'first remove HTTP from its 2 credentials. A credential that covers nothing else has to be deleted.',
    ],
  ])('says how to open it where %s', async (_case, held, how) => {
    server.use(
      listeners.get.success({ listeners: [listener(covered(...held))] }),
    );
    draw();

    const listed = await row('HTTP');
    expect(
      listed.getByText(`To open it, ${how}`, { exact: false }),
    ).toBeInTheDocument();
  });

  test('says what the receiver does while the list cannot be read', async () => {
    server.use(
      listeners.get.success({
        listeners: [
          listener({ closed_reason: 'Fix the list file' }),
          listener({
            name: 'grpc',
            closed_reason: 'Fix the list file',
            ...covered(EDGE),
          }),
        ],
      }),
    );
    draw();

    expect(await screen.findByText('Fix the list file')).toBeInTheDocument();
    expect(
      screen.getByText(/receiver keeps its last setting/),
    ).toBeInTheDocument();
    const listed = await row('HTTP');
    expect(listed.getByText('Unknown')).toBeInTheDocument();
    expect(listed.queryByRole('button')).not.toBeInTheDocument();
    expect((await row('gRPC')).getByText('Token required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  test('draws nothing for a session the engine refuses the list', async () => {
    server.use(listeners.get.error({ status: 403 }));
    draw();

    await waitFor(() => expect(requests).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Ingest listeners')).not.toBeInTheDocument();
  });

  test('says a failed read changes nothing, and reads again on Retry', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.error({ status: 500 }));
    draw();

    expect(
      await screen.findByText("Couldn't load listener status"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/doesn't change what the receiver accepts/),
    ).toBeInTheDocument();

    server.use(listeners.get.success());
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(
      await screen.findByRole('listitem', { name: 'HTTP listener' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Couldn't load listener status"),
    ).not.toBeInTheDocument();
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

  test('closes from one dialog, which says every sender is rejected', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await user.click(
      await screen.findByRole('button', { name: 'Close the HTTP listener' }),
    );
    expect(
      await screen.findByText(
        /every sender on HTTP is rejected, from every organisation, because no token exists/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/add an ingest credential for HTTP and give its token/),
    ).toBeInTheDocument();

    server.use(listeners.get.success({ listeners: [listener()] }));
    await user.type(screen.getByLabelText('Your password'), 'pw');
    await user.click(screen.getByRole('button', { name: 'Close listener' }));

    expect(await screen.findByText('HTTP listener closed')).toBeInTheDocument();
    expect(sent).toEqual([{ path: 'http/close', reauth: 'reauth-grant' }]);
    const listed = await row('HTTP');
    expect(await listed.findByText('Closed')).toBeInTheDocument();
    expect(
      listed.getByRole('button', { name: 'Open the HTTP listener' }),
    ).toBeInTheDocument();
  });

  test.each([
    [
      { name: 'acme', display_name: 'Acme Pty Ltd' },
      'It is stored under Acme Pty Ltd, your organisation.',
    ],
    [
      { name: null, display_name: null },
      'No organisation is named as yours, so it is stored as unassigned.',
    ],
  ])(
    'opens from one dialog, naming where the data lands: %o',
    async (yours, lands) => {
      const user = userEvent.setup();
      server.use(
        API_CONFIG_MOCKS.system.organisation.get.success({
          mockedResponse: yours,
        }),
      );
      draw();
      await user.click(
        await screen.findByRole('button', { name: 'Open the HTTP listener' }),
      );
      expect(await screen.findByText(lands)).toBeInTheDocument();

      await user.type(screen.getByLabelText('Your password'), 'pw');
      await user.click(screen.getByRole('button', { name: 'Open listener' }));

      expect(
        await screen.findByText('HTTP listener opened'),
      ).toBeInTheDocument();
      expect(sent).toEqual([{ path: 'http/open', reauth: 'reauth-grant' }]);
      await waitFor(async () =>
        expect(
          await screen.findByRole('listitem', { name: 'HTTP listener' }),
        ).toHaveFocus(),
      );
    },
  );

  test.each([
    [
      'covers more',
      EDGE,
      /Removing HTTP from that credential is the smaller step/,
    ],
    ['covers nothing else', AGENTS, /covers nothing else, so delete it/],
  ])(
    'asks for no password where a credential that %s landed since the list was read',
    async (_case, held, advice) => {
      const user = userEvent.setup();
      draw();
      const button = await screen.findByRole('button', {
        name: 'Open the HTTP listener',
      });
      server.use(
        listeners.get.success({ listeners: [listener(covered(held))] }),
      );
      await user.click(button);

      const dialog = within(await screen.findByRole('dialog'));
      expect(await dialog.findByText('HTTP stays closed.')).toBeInTheDocument();
      expect(
        await dialog.findByText(
          `Ingest credential '${held.name}' of Acme Pty Ltd covers it.`,
        ),
      ).toBeInTheDocument();
      expect(dialog.getByText(advice)).toBeInTheDocument();
      expect(dialog.queryByLabelText('Your password')).not.toBeInTheDocument();
      expect(sent).toEqual([]);
    },
  );

  test.each([
    [
      'Opens at restart',
      { token_required: false },
      'Restart the receiver to open HTTP',
      'The receiver may still ask for a token until it restarts.',
    ],
    [
      'Closes at restart',
      {},
      'Restart the receiver to close HTTP',
      'The receiver may still accept senders without a token until it restarts.',
    ],
  ])(
    'says %s from the list alone, with the command to copy',
    async (tag, overrides, title, meanwhile) => {
      server.use(
        listeners.get.success({
          listeners: [
            listener({
              ...overrides,
              restart_required: ['make apply SERVICES=dfe-receiver'],
            }),
          ],
        }),
      );
      draw();

      const listed = await row('HTTP');
      expect(await listed.findByText(tag)).toBeInTheDocument();
      expect(listed.queryByText('Closed')).not.toBeInTheDocument();
      expect(listed.getByText(title)).toBeInTheDocument();
      expect(listed.getByText(meanwhile)).toBeInTheDocument();
      // The block draws each token apart, so the command is the code's text.
      expect(listed.getByRole('code').textContent).toBe(
        'make apply SERVICES=dfe-receiver',
      );
      expect(
        listed.getByRole('button', { name: 'Copy to clipboard' }),
      ).toBeInTheDocument();
    },
  );

  test('gives a recreate as the command alone', async () => {
    server.use(
      listeners.get.success({
        listeners: [
          listener({
            restart_required: [
              'recreate required: make apply SERVICES=dfe-receiver',
            ],
          }),
        ],
      }),
    );
    draw();

    const listed = await row('HTTP');
    expect(listed.getByRole('code').textContent).toBe(
      'make apply SERVICES=dfe-receiver',
    );
  });

  test('writes the same state again on Retry, where the receiver was not written', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(
      listenerClose.post.success({
        appsSyncError: 'the deploy repo could not be brought into step',
      }),
      listeners.get.success({ listeners: [listener()] }),
    );
    await closeHttp(user);

    const listed = await row('HTTP');
    expect(await listed.findByText('Close not applied')).toBeInTheDocument();
    expect(
      listed.getByText(
        "Not closed yet. The receiver's settings weren't written.",
      ),
    ).toBeInTheDocument();
    expect(listed.queryByText(/deploy repo/)).not.toBeInTheDocument();
    expect(screen.queryByText('HTTP listener closed')).not.toBeInTheDocument();

    server.use(listenerClose.post.success());
    await confirm(user, 'Retry closing the HTTP listener', 'Close listener');

    expect(await screen.findByText('HTTP listener closed')).toBeInTheDocument();
    expect(sent.map((call) => call.path)).toEqual(['http/close', 'http/close']);
    expect(await listed.findByText('Closed')).toBeInTheDocument();
    expect(
      listed.queryByRole('button', { name: /Retry/ }),
    ).not.toBeInTheDocument();
  });

  test.each([
    [
      'the list still reads open',
      false,
      'Not closed. HTTP is still open. Someone else saved a change. Press Close listener to try again.',
    ],
    [
      'the list reads closed',
      true,
      'The list shows HTTP closed, and the change may not be saved. Someone else saved a change. Press Close listener to try again.',
    ],
  ])('opens a refusal with the state where %s', async (_case, after, shown) => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(
      listenerClose.post.error({
        status: 409,
        body: {
          title: 'Conflict',
          code: 'conflict',
          detail: 'Someone else saved a change',
        },
      }),
      listeners.get.success({
        listeners: [listener({ token_required: after })],
      }),
    );
    await closeHttp(user);

    expect(await screen.findByText(shown)).toBeInTheDocument();
  });

  test('keeps the password prompt for a wrong password', async () => {
    server.use(API_CONFIG_MOCKS.auth.reauth.post.error());
    const user = userEvent.setup();
    draw();
    await openHttp(user);

    expect(await screen.findByText('Invalid password')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  test('cancelling writes nothing', async () => {
    const user = userEvent.setup();
    draw();
    await user.click(
      await screen.findByRole('button', { name: 'Open the HTTP listener' }),
    );
    await screen.findByLabelText('Your password');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(sent).toEqual([]);
    expect(screen.queryByText('HTTP listener opened')).not.toBeInTheDocument();
  });
});
