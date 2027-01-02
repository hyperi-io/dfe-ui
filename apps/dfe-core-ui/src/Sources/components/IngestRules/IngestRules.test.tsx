import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { IngestProcedures } from '@/Sources/components/IngestProcedures';
import { DeploymentCompatibility } from './DeploymentCompatibility';
import { server } from './IngestRules.mocks';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

type Captured = { ifMatch: string | null; body: unknown };

const captureOrder = (captured: Captured[]) =>
  http.post('/api/v1/ingest/rules/order', async ({ request }) => {
    captured.push({
      ifMatch: request.headers.get('If-Match'),
      body: await request.json(),
    });
    return HttpResponse.json({
      dry_run: false,
      reload: 'hot',
      apps_synced: [],
      restart_required: [],
      target: '_source',
      blocks: [],
    });
  });

const sourceList = () =>
  screen.findByRole('list', { name: 'Source rules order' });

const sourceOrder = async () =>
  within(await sourceList())
    .getAllByRole('listitem')
    .map((item) => item.getAttribute('data-testid'));

describe('the ingest rule order', () => {
  it('lists each field in the order it runs, profiles by title and the default pinned last', async () => {
    render(<IngestProcedures />, { wrapper });

    expect(await sourceOrder()).toEqual([
      'rule-block-source.cisco-ios',
      'rule-block-source.okta',
      'rule-block-compat.dfe-legacy-2x',
      'rule-block-default',
    ]);
    const list = await sourceList();
    expect(
      await within(list).findByText('DFE 2.0 and 2.1 senders'),
    ).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'okta' })).toHaveAttribute(
      'href',
      '/sources?source_name=okta',
    );
    expect(
      screen.getByRole('list', { name: 'Org rules order' }),
    ).toBeInTheDocument();
  });

  it('saves a move with the revision it was read at and every movable block', async () => {
    const user = userEvent.setup();
    const captured: Captured[] = [];
    server.use(captureOrder(captured));
    render(<IngestProcedures />, { wrapper });

    await user.click(
      await screen.findByRole('button', { name: 'Move okta up' }),
    );
    expect(
      screen.getByText('This order is not saved yet.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save order' }));

    await waitFor(() => expect(captured).toHaveLength(1));
    expect(captured[0]).toEqual({
      ifMatch: '"order-1"',
      body: {
        target: '_source',
        blocks: ['source.okta', 'source.cisco-ios', 'compat.dfe-legacy-2x'],
      },
    });
    expect(await screen.findByText('Order saved')).toBeInTheDocument();
  });

  it('explains a 409 with the blocks that changed and reloads them for a retry', async () => {
    const user = userEvent.setup();
    server.use(API_CONFIG_MOCKS.ingest.rulesOrder.post.error());
    render(<IngestProcedures />, { wrapper });

    await user.click(
      await screen.findByRole('button', { name: 'Move okta up' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save order' }));

    expect(
      await screen.findByText('The blocks changed since this page loaded'),
    ).toBeInTheDocument();
    // Named as the list names them, not by block id.
    expect(screen.getByText('Added since: syslog')).toBeInTheDocument();
    expect(
      screen.getByText('Gone since: DFE 2.0 and 2.1 senders'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reload' }));

    await waitFor(() =>
      expect(
        screen.queryByText('The blocks changed since this page loaded'),
      ).not.toBeInTheDocument(),
    );
    expect((await sourceOrder())[0]).toBe('rule-block-source.cisco-ios');
  });

  it('says someone else changed the order first on a 412', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.ingest.rulesOrder.post.error({
        status: 412,
        body: {
          title: 'Error',
          code: 'etag_mismatch',
          detail: 'If-Match does not match the current ETag',
          etag: '"order-2"',
        },
      }),
    );
    render(<IngestProcedures />, { wrapper });

    await user.click(
      await screen.findByRole('button', { name: 'Move okta up' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save order' }));

    expect(
      await screen.findByText('Someone else changed this first'),
    ).toBeInTheDocument();
  });

  it('will not save without a revision the browser can read', async () => {
    const user = userEvent.setup();
    server.use(API_CONFIG_MOCKS.ingest.rules.get.success({ etag: null }));
    render(<IngestProcedures />, { wrapper });

    expect(
      await screen.findByText('This order is read only here'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move okta up' }));

    expect(screen.getByRole('button', { name: 'Save order' })).toBeDisabled();
  });
});

describe('DeploymentCompatibility', () => {
  it('binds a profile for every source and saves it against the revision read', async () => {
    const user = userEvent.setup();
    const captured: Captured[] = [];
    server.use(
      http.put('/api/v1/ingest/compat', async ({ request }) => {
        captured.push({
          ifMatch: request.headers.get('If-Match'),
          body: await request.json(),
        });
        return HttpResponse.json({
          dry_run: false,
          reload: 'hot',
          apps_synced: [],
          restart_required: [],
          profiles: [{ profile: 'elastic-agent' }],
        });
      }),
    );
    render(<DeploymentCompatibility />, { wrapper });

    await user.click(
      await screen.findByRole('switch', {
        name: 'Bind Elastic Agent and Beats',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save profiles' }));

    await waitFor(() => expect(captured).toHaveLength(1));
    expect(captured[0]).toEqual({
      ifMatch: '"compat-1"',
      body: { profiles: [{ profile: 'elastic-agent' }] },
    });
    expect(await screen.findByText('Profiles saved')).toBeInTheDocument();
  });

  it('offers the optional rows of a bound profile', async () => {
    const user = userEvent.setup();
    render(<DeploymentCompatibility />, { wrapper });

    await user.click(
      await screen.findByRole('switch', {
        name: 'Bind Elastic Agent and Beats',
      }),
    );

    expect(
      screen.getByRole('checkbox', { name: 'org-from-namespace' }),
    ).toBeInTheDocument();
  });

  it('asks for a reload when the bindings moved under the save', async () => {
    const user = userEvent.setup();
    server.use(API_CONFIG_MOCKS.ingest.compat.put.error());
    render(<DeploymentCompatibility />, { wrapper });

    await user.click(
      await screen.findByRole('switch', {
        name: 'Bind DFE 2.0 and 2.1 senders',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save profiles' }));

    expect(
      await screen.findByText('Someone else changed this first'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });
});

describe('a profile binding draft', () => {
  const builder = buildTestWrapper().withTheme().withReactQuery();
  const readAgain = () => builder.queryClient?.refetchQueries();
  const elastic = { profile: 'elastic-agent' };
  const open = async (...handlers: Parameters<typeof server.use>) => {
    const user = userEvent.setup();
    server.use(...handlers);
    builder.queryClient?.clear();
    render(<DeploymentCompatibility />, { wrapper: builder.wrapper });
    await user.click(
      await screen.findByRole('switch', {
        name: 'Bind Elastic Agent and Beats',
      }),
    );
    return user;
  };
  const save = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Save profiles' }));
  const movedOn = () =>
    API_CONFIG_MOCKS.ingest.compat.get.success({
      profiles: [{ profile: 'dfe-legacy-2x' }],
      etag: '"compat-2"',
    });

  it('follows the engine once a switch is put back', async () => {
    const user = await open();
    await user.click(
      screen.getByRole('switch', { name: 'Bind Elastic Agent and Beats' }),
    );

    server.use(
      API_CONFIG_MOCKS.ingest.compat.get.success({ profiles: [elastic] }),
    );
    await readAgain();

    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Bind Elastic Agent and Beats' }),
      ).toBeChecked(),
    );
    expect(screen.queryByText('These profiles are not saved yet.')).toBeNull();
  });

  it('is sent with the revision it was made on once the bindings move under it', async () => {
    const sent: (string | null)[] = [];
    const user = await open(
      http.put('/api/v1/ingest/compat', ({ request }) => {
        sent.push(request.headers.get('If-Match'));
        return HttpResponse.json({ profiles: [elastic] });
      }),
    );

    server.use(movedOn());
    await readAgain();
    await save(user);

    await waitFor(() => expect(sent).toEqual(['"compat-1"']));
  });

  it('survives a reload that fails', async () => {
    const user = await open(API_CONFIG_MOCKS.ingest.compat.put.error());
    await save(user);

    server.use(
      http.get('/api/v1/ingest/compat', () =>
        HttpResponse.json(
          { title: 'Error', code: 'down', detail: 'the engine is down' },
          { status: 503 },
        ),
      ),
    );
    await user.click(await screen.findByRole('button', { name: 'Reload' }));

    expect(await screen.findByText('the engine is down')).toBeInTheDocument();
    expect(
      screen.getByText('These profiles are not saved yet.'),
    ).toBeInTheDocument();
  });

  it('stops saying it waits for review once the engine reads it back', async () => {
    const user = await open(
      http.put('/api/v1/ingest/compat', () =>
        HttpResponse.json({
          dry_run: false,
          apps_synced: [],
          restart_required: [],
          review_required: true,
          profiles: [elastic],
        }),
      ),
    );
    await save(user);
    const waiting = 'The profiles change is waiting for review';
    expect(await screen.findByText(waiting)).toBeInTheDocument();

    server.use(
      API_CONFIG_MOCKS.ingest.compat.get.success({ profiles: [elastic] }),
    );
    await readAgain();

    await waitFor(() => expect(screen.queryByText(waiting)).toBeNull());
  });
});

describe('an ingest order draft', () => {
  const builder = buildTestWrapper().withTheme().withReactQuery();
  const readAgain = () => builder.queryClient?.refetchQueries();
  const block = (id: string, index: number) => ({
    id,
    position: index + 1,
    target: '_source',
    kind: id === 'default' ? 'default' : 'source',
    name: id.replace('source.', ''),
    pinned: id === 'default',
    compiled: true,
    rules: [],
    warnings: [],
  });
  const rules = (names: string[], etag: string) =>
    http.get('/api/v1/ingest/rules', () =>
      HttpResponse.json(
        {
          items: [...names.map((name) => `source.${name}`), 'default'].map(
            block,
          ),
          next_page_token: null,
        },
        { headers: { ETag: etag } },
      ),
    );
  const open = async (...handlers: Parameters<typeof server.use>) => {
    const user = userEvent.setup();
    server.use(rules(['cisco', 'okta', 'syslog'], '"first"'), ...handlers);
    builder.queryClient?.clear();
    render(<IngestProcedures />, { wrapper: builder.wrapper });
    await user.click(
      await screen.findByRole('button', { name: 'Move okta up' }),
    );
    return user;
  };
  const save = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Save order' }));

  it('follows the engine once a move is put back', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Move okta down' }));

    server.use(rules(['syslog', 'cisco', 'okta'], '"second"'));
    await readAgain();

    await waitFor(async () =>
      expect(await sourceOrder()).toEqual([
        'rule-block-source.syslog',
        'rule-block-source.cisco',
        'rule-block-source.okta',
        'rule-block-default',
      ]),
    );
    expect(screen.queryByText('This order is not saved yet.')).toBeNull();
  });

  it('is sent with the revision it was made on once the list moves under it', async () => {
    const captured: Captured[] = [];
    const user = await open(captureOrder(captured));

    server.use(rules(['syslog', 'cisco', 'okta'], '"second"'));
    await readAgain();
    await save(user);

    await waitFor(() => expect(captured).toHaveLength(1));
    expect(captured[0]?.ifMatch).toBe('"first"');
  });

  it('survives a reload that fails', async () => {
    const user = await open(
      API_CONFIG_MOCKS.ingest.rulesOrder.post.error({
        status: 412,
        body: { title: 'Error', code: 'etag_mismatch', detail: 'stale' },
      }),
    );
    await save(user);

    server.use(
      http.get('/api/v1/ingest/rules', () =>
        HttpResponse.json(
          { title: 'Error', code: 'down', detail: 'the engine is down' },
          { status: 503 },
        ),
      ),
    );
    await user.click(await screen.findByRole('button', { name: 'Reload' }));

    expect(await screen.findByText('the engine is down')).toBeInTheDocument();
    expect(
      screen.getByText('Someone else changed this first'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This order is not saved yet.'),
    ).toBeInTheDocument();
  });

  it('stops saying it waits for review once the engine reads it back', async () => {
    const user = await open(
      http.post('/api/v1/ingest/rules/order', () =>
        HttpResponse.json({
          dry_run: false,
          apps_synced: [],
          restart_required: [],
          review_required: true,
          target: '_source',
          blocks: [],
        }),
      ),
    );
    await save(user);
    const waiting = 'The order change is waiting for review';
    expect(await screen.findByText(waiting)).toBeInTheDocument();

    server.use(rules(['okta', 'cisco', 'syslog'], '"second"'));
    await readAgain();

    await waitFor(() => expect(screen.queryByText(waiting)).toBeNull());
  });
});

describe('an ingest write held for review', () => {
  const PR = 'https://github.com/acme/deploy/pull/7';
  const held = {
    dry_run: false,
    apps_synced: [],
    restart_required: [],
    review_required: true,
    pr_url: PR,
  };

  it.each([
    {
      write: 'rule order',
      element: <IngestProcedures />,
      presses: [
        ['button', 'Move okta up'],
        ['button', 'Save order'],
      ],
      title: 'The order change is waiting for review',
      saved: 'Order saved',
    },
    {
      write: 'compatibility binding',
      element: <DeploymentCompatibility />,
      presses: [
        ['switch', 'Bind Elastic Agent and Beats'],
        ['button', 'Save profiles'],
      ],
      title: 'The profiles change is waiting for review',
      saved: 'Profiles saved',
    },
  ])(
    'says a $write is waiting and not saved',
    async ({ element, presses, title, saved }) => {
      const user = userEvent.setup();
      server.use(
        http.post('/api/v1/ingest/rules/order', () =>
          HttpResponse.json({ ...held, target: '_source', blocks: [] }),
        ),
        http.put('/api/v1/ingest/compat', () =>
          HttpResponse.json({ ...held, profiles: [] }),
        ),
      );
      render(element, { wrapper });

      for (const [role, name] of presses) {
        await user.click(await screen.findByRole(role, { name }));
      }

      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      expect(screen.queryByText(saved)).toBeNull();
    },
  );
});
