import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { createQueryClient } from '@/core/config/api/queryClient';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  TIngestListener,
  TListenerCredential,
} from '@/Settings/hooks/ingestListeners/types';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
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
  receiver_in_step: true,
  restart_command: null,
  ...overrides,
});

const COMMAND = 'make apply SERVICES=dfe-receiver';
/** A listener on a Docker deployment, where the operator restarts the receiver. */
const docker = (overrides: Partial<TIngestListener> = {}) =>
  listener({ restart_command: COMMAND, ...overrides });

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
    [
      'HTTP',
      'Closed',
      '0 ingest credentials',
      /rejected until it is opened.*synthetic data still gets in/,
    ],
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
          listener({ closed_reason: 'Fix the list file.' }),
          listener({
            name: 'grpc',
            closed_reason: 'Fix the list file.',
            ...covered(EDGE),
          }),
        ],
      }),
    );
    draw();

    expect(
      await screen.findByText('Fix the list file. Then press Retry.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Open listeners will start rejecting senders'),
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
      screen.getByText(/keeps running with its current settings/),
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
        /Every sender on HTTP is rejected, from every organisation, because no token exists/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("DFE's own synthetic data still gets in."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/create an ingest credential and give its token/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/There is no command to run here/),
    ).toBeInTheDocument();
    // The block draws each token apart, so the path is the code's text.
    expect(
      within(screen.getByRole('dialog')).getByRole('code').textContent,
    ).toBe('/api/v1/orgs/{org}/ingest-credentials/{credential}');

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
      'Data sent without a token is stored under Acme Pty Ltd, your organisation.',
    ],
    [
      { name: null, display_name: null },
      'No organisation is named as yours, so data sent without a token is stored as unassigned.',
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
    ['covers nothing else', AGENTS, /delete it, then open the listener here/],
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
      expect(
        await dialog.findByText(
          'HTTP requires a token. Senders with a valid one can still send.',
        ),
      ).toBeInTheDocument();
      expect(dialog.getByText("HTTP can't be opened yet")).toBeInTheDocument();
      expect(
        await dialog.findByText(
          `Ingest credential '${held.name}' of Acme Pty Ltd covers it.`,
        ),
      ).toBeInTheDocument();
      expect(dialog.getByText(advice)).toBeInTheDocument();
      expect(
        dialog.getByText(/in If-Match, keeping its orgs and default_org/),
      ).toBeInTheDocument();
      expect(dialog.getByRole('code').textContent).toBe(
        `/api/v1/orgs/acme/ingest-credentials/${held.name}`,
      );
      expect(dialog.queryByLabelText('Your password')).not.toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'OK' })).toBeInTheDocument();
      expect(sent).toEqual([]);
    },
  );

  test.each([
    [
      'http',
      'HTTP',
      "May still be open. Closes by the receiver's next restart.",
    ],
    ['grpc', 'gRPC', "Open. Closes at the receiver's next restart."],
    ['otlp', 'OTLP', "Open over gRPC. Closes at the receiver's next restart."],
  ] as const)(
    'says what %s does now while a close waits, and offers to keep it open',
    async (name, label, why) => {
      server.use(
        listeners.get.success({
          listeners: [docker({ name, restart_required: [COMMAND] })],
        }),
      );
      draw();

      const listed = await row(label);
      expect(await listed.findByText('Closes at restart')).toBeInTheDocument();
      expect(listed.getByText(why)).toBeInTheDocument();
      expect(listed.queryByText('Closed')).not.toBeInTheDocument();
      expect(
        listed.getByRole('button', {
          name: `Keep the ${label} listener open`,
        }),
      ).toHaveTextContent('Keep open');
      expect(listed.getByRole('code').textContent).toBe(COMMAND);
      expect(
        listed.getByText(/Every listener on it stops for a few seconds/),
      ).toBeInTheDocument();
    },
  );

  test('says an open may already be in force, and offers to keep it closed', async () => {
    server.use(
      listeners.get.success({
        listeners: [
          docker({ token_required: false, restart_required: [COMMAND] }),
        ],
      }),
    );
    draw();

    const listed = await row('HTTP');
    expect(await listed.findByText('Opens at restart')).toBeInTheDocument();
    expect(
      listed.getByText(
        "May already be open. Opens by the receiver's next restart.",
      ),
    ).toBeInTheDocument();
    expect(
      listed.getByRole('button', { name: 'Keep the HTTP listener closed' }),
    ).toHaveTextContent('Keep closed');
  });

  test('reads the list again on Check again', async () => {
    const user = userEvent.setup();
    server.use(
      listeners.get.success({
        listeners: [docker({ restart_required: [COMMAND] })],
      }),
    );
    draw();
    const listed = await row('HTTP');
    server.use(listeners.get.success({ listeners: [docker()] }));

    await user.click(listed.getByRole('button', { name: 'Check again' }));

    expect(await listed.findByText('Closed')).toBeInTheDocument();
  });

  test('gives a recreate as the command alone', async () => {
    server.use(
      listeners.get.success({
        listeners: [
          docker({ restart_required: [`recreate required: ${COMMAND}`] }),
        ],
      }),
    );
    draw();

    const listed = await row('HTTP');
    expect(listed.getByRole('code').textContent).toBe(COMMAND);
  });

  test.each([
    [
      'http',
      'Close the HTTP listener',
      'HTTP closes as soon as the receiver reloads its settings, or at its next restart at the latest.',
    ],
    [
      'grpc',
      'Close the gRPC listener',
      'gRPC stays open until you restart the receiver.',
    ],
    [
      'otlp',
      'Close the OTLP listener',
      'OTLP over HTTP closes as soon as the receiver reloads its settings. OTLP over gRPC stays open until you restart the receiver.',
    ],
  ] as const)(
    'says when closing %s takes hold on Docker, with the command',
    async (name, button, when) => {
      const user = userEvent.setup();
      server.use(
        listeners.get.success({
          listeners: [docker({ name, token_required: false })],
        }),
      );
      draw();
      await user.click(await screen.findByRole('button', { name: button }));

      const dialog = within(await screen.findByRole('dialog'));
      expect(await dialog.findByText(when)).toBeInTheDocument();
      expect(dialog.getAllByRole('code')[0]?.textContent).toBe(COMMAND);
    },
  );

  test.each([
    ['close', {}, 'open', 'Close not confirmed', 'Keep the HTTP listener open'],
    [
      'open',
      { token_required: false },
      'closed',
      'Open not confirmed',
      'Keep the HTTP listener closed',
    ],
  ])(
    'writes a missed %s on Retry, which the list still reports after a reload',
    async (change, overrides, now, tag, keep) => {
      const user = userEvent.setup();
      server.use(
        listeners.get.success({
          listeners: [listener({ ...overrides, receiver_in_step: false })],
        }),
      );
      draw();

      const listed = await row('HTTP');
      expect(await listed.findByText(tag)).toBeInTheDocument();
      expect(
        listed.getByText(
          `May still be ${now}. The engine can't confirm the receiver has this.`,
        ),
      ).toBeInTheDocument();
      expect(
        listed.getByText(/The engine doesn't retry by itself/),
      ).toBeInTheDocument();
      expect(listed.getByRole('button', { name: keep })).toBeInTheDocument();

      server.use(listeners.get.success({ listeners: [listener(overrides)] }));
      await user.click(listed.getByRole('button', { name: /^Retry/ }));
      await user.type(await screen.findByLabelText('Your password'), 'pw');
      const write = change === 'close' ? 'Close listener' : 'Open listener';
      await user.click(screen.getByRole('button', { name: write }));

      await waitFor(() =>
        expect(listed.queryByText(tag)).not.toBeInTheDocument(),
      );
      expect(sent.map((call) => call.path)).toEqual([`http/${change}`]);
      expect(
        listed.queryByRole('button', { name: /^Retry/ }),
      ).not.toBeInTheDocument();
    },
  );

  test('keeps the failed state from its own write, then clears it on Retry', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(
      listenerClose.post.success({
        appsSyncError: 'the deploy repo could not be brought into step',
      }),
      listeners.get.success({
        listeners: [listener({ receiver_in_step: false })],
      }),
    );
    await closeHttp(user);

    const listed = await row('HTTP');
    expect(await listed.findByText('Close not confirmed')).toBeInTheDocument();
    expect(
      listed.getByText(
        "May still be open. The engine can't confirm the receiver has this.",
      ),
    ).toBeInTheDocument();
    expect(
      listed.getByText('the deploy repo could not be brought into step'),
    ).toBeInTheDocument();
    expect(screen.queryByText('HTTP listener closed')).not.toBeInTheDocument();

    server.use(
      listenerClose.post.success(),
      listeners.get.success({ listeners: [listener()] }),
    );
    await confirm(user, 'Retry closing the HTTP listener', 'Close listener');

    expect(await screen.findByText('HTTP listener closed')).toBeInTheDocument();
    expect(await listed.findByText('Closed')).toBeInTheDocument();
  });

  test('claims no state after a conflict, and reloads', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(
      listenerClose.post.error({
        status: 409,
        body: { title: 'Conflict', code: 'conflict', detail: 'Moved' },
      }),
    );
    await closeHttp(user);

    expect(
      await screen.findByText(
        'Someone else changed this. Reload to see the current state.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/still shows HTTP open/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Your password')).not.toBeInTheDocument();
    server.use(listeners.get.success({ listeners: [listener()] }));
    await user.click(screen.getByRole('button', { name: 'Reload' }));

    expect(await (await row('HTTP')).findByText('Closed')).toBeInTheDocument();
  });

  test.each([
    [
      'the list still reads open',
      false,
      'Not confirmed closed. The list still shows HTTP open. The engine could not save. Press Close listener to try again.',
    ],
    [
      'the list reads closed',
      true,
      'The list shows HTTP closed, and the change may not be saved. The engine could not save. Press Close listener to try again.',
    ],
  ])('opens a failure with the state where %s', async (_case, after, shown) => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(
      listenerClose.post.error({
        status: 503,
        body: {
          title: 'Unavailable',
          code: 'service_unavailable',
          detail: 'The engine could not save',
        },
      }),
      listeners.get.success({
        listeners: [listener({ token_required: after })],
      }),
    );
    await closeHttp(user);

    expect(await screen.findByText(shown)).toBeInTheDocument();

    server.use(API_CONFIG_MOCKS.auth.reauth.post.error());
    await user.type(screen.getByLabelText('Your password'), 'mistyped');
    await user.click(screen.getByRole('button', { name: 'Close listener' }));

    expect(await screen.findByText('Invalid password')).toBeInTheDocument();
    expect(screen.queryByText(/Nothing was changed/)).not.toBeInTheDocument();
  });

  test('counts the credentials it can not name, and offers no path for them', async () => {
    const user = userEvent.setup();
    draw();
    const button = await screen.findByRole('button', {
      name: 'Open the HTTP listener',
    });
    server.use(
      listeners.get.success({
        listeners: [listener({ credential_count: 2, credentials: [] })],
      }),
    );
    await user.click(button);

    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByText(
        "Ingest credentials of organisations you can't see cover it too (2). Their administrators have to change those.",
      ),
    ).toBeInTheDocument();
    expect(dialog.queryByRole('code')).not.toBeInTheDocument();
    expect(dialog.queryByText(/delete them/)).not.toBeInTheDocument();
    expect(
      (await row('HTTP')).getByText(/including those of organisations/),
    ).toBeInTheDocument();
  });

  test('keeps the password prompt for a wrong password', async () => {
    server.use(API_CONFIG_MOCKS.auth.reauth.post.error());
    const user = userEvent.setup();
    draw();
    await openHttp(user);

    expect(await screen.findByText('Invalid password')).toBeInTheDocument();
    expect(screen.getByText('Nothing was changed.')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  test.each([
    ['the receiver is not confirmed', { receiverInStep: false }, {}],
    ['credentials still send', {}, covered(EDGE)],
  ])('announces nothing closed where %s', async (_case, answer, held) => {
    const user = userEvent.setup();
    server.use(
      listeners.get.success({
        listeners: [listener({ ...held, receiver_in_step: false })],
      }),
    );
    draw();
    await screen.findByText('Close not confirmed');
    server.use(listenerClose.post.success(answer));
    await confirm(user, 'Retry closing the HTTP listener', 'Close listener');

    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('HTTP listener closed')).not.toBeInTheDocument();
    expect(screen.queryByText('HTTP listener requires a token') !== null).toBe(
      'credential_count' in held,
    );
  });

  test('drops the restart its write asked for once the list does', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(
      listenerClose.post.success({ restartRequired: [COMMAND] }),
      listeners.get.success({
        listeners: [docker({ restart_required: [COMMAND] })],
      }),
    );
    await closeHttp(user);
    const listed = await row('HTTP');
    server.use(listeners.get.success({ listeners: [docker()] }));
    await user.click(
      await listed.findByRole('button', { name: 'Check again' }),
    );

    expect(await listed.findByText('Closed')).toBeInTheDocument();
  });

  test('shows what the write answered when the list cannot be read after it', async () => {
    const user = userEvent.setup();
    server.use(listeners.get.success({ listeners: [open()] }));
    draw();
    await screen.findByRole('button', { name: 'Close the HTTP listener' });
    server.use(listeners.get.error());
    await closeHttp(user);

    expect(
      await screen.findByText("Couldn't read the listeners again"),
    ).toBeInTheDocument();
    const listed = await row('HTTP');
    expect(listed.getByText('Closed')).toBeInTheDocument();
    expect(
      listed.getByRole('button', { name: 'Open the HTTP listener' }),
    ).toBeDisabled();
  });

  test.each([
    [
      'cannot be read again',
      listeners.get.error(),
      "The list couldn't be read again, so it may be out of date.",
    ],
    [
      'turns out unreadable',
      listeners.get.success({
        listeners: [listener({ closed_reason: 'Fix the list file.' })],
      }),
      'Fix the list file.',
    ],
  ])(
    'asks for no password to open where the list %s',
    async (_case, reread, says) => {
      const user = userEvent.setup();
      draw();
      const button = await screen.findByRole('button', {
        name: 'Open the HTTP listener',
      });
      server.use(reread);
      await user.click(button);

      const dialog = within(await screen.findByRole('dialog'));
      expect(await dialog.findByText(says)).toBeInTheDocument();
      expect(dialog.queryByLabelText('Your password')).not.toBeInTheDocument();
    },
  );

  test('stays open until a write it sent is answered', async () => {
    let answer = () => {};
    server.use(
      listeners.get.success({ listeners: [open()] }),
      http.post('/api/v1/ingest/listeners/http/close', async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        return HttpResponse.json(
          { title: 'Unavailable', detail: 'The engine could not save' },
          { status: 503 },
        );
      }),
    );
    const user = userEvent.setup();
    draw();
    await closeHttp(user);
    await waitFor(() => expect(sent).toHaveLength(1));
    await user.keyboard('{Escape}');

    expect(
      within(screen.getByRole('dialog')).queryByRole('button', {
        name: 'Close',
      }),
    ).not.toBeInTheDocument();
    answer();
    expect(
      await screen.findByText(/The engine could not save/),
    ).toBeInTheDocument();
  });

  test('takes no password for a retry whose direction has changed', async () => {
    const user = userEvent.setup();
    const behind = { receiver_in_step: false, restart_required: [COMMAND] };
    server.use(listeners.get.success({ listeners: [docker(behind)] }));
    draw();
    await user.click(
      await screen.findByRole('button', {
        name: 'Retry closing the HTTP listener',
      }),
    );
    await screen.findByLabelText('Your password');
    server.use(
      listeners.get.success({
        listeners: [docker({ ...behind, token_required: false })],
      }),
    );
    fireEvent.click(screen.getByText('Check again'));

    expect(
      await screen.findByText(
        'Someone else changed this. Reload to see the current state.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Your password')).not.toBeInTheDocument();
  });

  test('says where open data lands is unknown, and looks again', async () => {
    const user = userEvent.setup();
    server.use(API_CONFIG_MOCKS.system.organisation.get.error({ status: 503 }));
    draw();
    await user.click(
      await screen.findByRole('button', { name: 'Open the HTTP listener' }),
    );
    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByText(/is stored isn't known/)).toBeInTheDocument();
    server.use(
      API_CONFIG_MOCKS.system.organisation.get.success({
        mockedResponse: { name: 'acme', display_name: 'Acme Pty Ltd' },
      }),
    );
    await user.click(again);

    expect(
      await screen.findByText(/stored under Acme Pty Ltd/),
    ).toBeInTheDocument();
  });

  test('reads the list again after a refused token is renewed', async () => {
    let reads = 0;
    server.use(
      http.get(listeners.mockedUrl, () =>
        ++reads === 1
          ? HttpResponse.json({ title: 'Unauthorized' }, { status: 401 })
          : HttpResponse.json({ items: [listener()] }),
      ),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <App>
          <IngestListeners />
        </App>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole(
        'listitem',
        { name: 'HTTP listener' },
        { timeout: 5_000 },
      ),
    ).toBeInTheDocument();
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

  test.each([
    ['open', openHttp, listener()],
    ['close', closeHttp, open()],
  ])(
    'sends no %s when cancelled during the password check',
    async (_change, submit, state) => {
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let answered = false;
      server.use(
        listeners.get.success({ listeners: [state] }),
        http.post('/api/v1/auth/reauth', async () => {
          await held;
          answered = true;
          return HttpResponse.json({ grant: 'reauth-grant' });
        }),
      );
      const user = userEvent.setup();
      draw();

      await submit(user);
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      release();
      await waitFor(() => expect(answered).toBe(true));
      // The answer reaches the client a turn after the handler returns it.
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(sent).toEqual([]);
    },
  );
});
