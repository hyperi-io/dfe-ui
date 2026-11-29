import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { TAppConfigField } from '@/core/hooks/apps/config/useFetchAppConfig/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { problem } from '@/core/utils/test-utils/problem';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppConfigCard } from '.';
import { CONFIG_URL, INSTANCE, SERVICE, server } from './AppConfigCard.mocks';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const renderCard = () =>
  render(<AppConfigCard service={SERVICE} instance={INSTANCE} />, { wrapper });

// Sections start closed, so a test reading the options opens every one
const renderOpenCard = async () => {
  const user = userEvent.setup();
  renderCard();
  for (const header of await screen.findAllByRole('button', {
    expanded: false,
  })) {
    await user.click(header);
  }
};

const capturePut = (body: { current: Record<string, unknown> | null }) =>
  http.put(CONFIG_URL, async ({ request }) => {
    body.current = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      changed: true,
      commit_sha: 'abc1234',
      auto_merged: true,
      review_required: false,
      pr_url: null,
      validation: null,
      reload: 'roll',
      custom_env: '',
    });
  });

describe('AppConfigCard', () => {
  it('starts each section closed, its header counting the overrides inside', async () => {
    renderCard();

    const batch = await screen.findByRole('button', { name: /^batch/ });
    expect(batch).toHaveAttribute('aria-expanded', 'false');
    expect(batch).toHaveTextContent('1 overridden');
    expect(
      screen.getByRole('button', { name: /^general/ }),
    ).not.toHaveTextContent('overridden');
    expect(
      screen.queryByLabelText('Maximum records per batch'),
    ).not.toBeInTheDocument();
  });

  it('counts the unsaved edits on the section that holds them', async () => {
    const user = userEvent.setup();
    await renderOpenCard();

    await user.type(
      await screen.findByLabelText('Maximum records per batch'),
      '250',
    );

    expect(screen.getByRole('button', { name: /^batch/ })).toHaveTextContent(
      '1 unsaved',
    );
    expect(
      screen.getByRole('button', { name: /^kafka/ }),
    ).not.toHaveTextContent('unsaved');
  });

  it('shows every declared option, grouped by the section its path names', async () => {
    await renderOpenCard();

    expect(
      await screen.findByText('Maximum records per batch'),
    ).toBeInTheDocument();
    expect(screen.getByText('Kafka brokers')).toBeInTheDocument();
    expect(screen.getByText('Log level')).toBeInTheDocument();
    expect(screen.getByText('batch')).toBeInTheDocument();
    expect(screen.getByText('kafka')).toBeInTheDocument();
    expect(screen.getByText('general')).toBeInTheDocument();
  });

  // Derek's rule: a default renders as grey placeholder text, never as a value
  // sitting in the box where it cannot be told apart from something set.
  it('renders an unset option with its default as placeholder, not as a value', async () => {
    await renderOpenCard();

    const input = await screen.findByLabelText('Maximum records per batch');
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('placeholder', '1000');
  });

  it('marks an override so it cannot be mistaken for a default', async () => {
    await renderOpenCard();

    await screen.findByText('Batch timeout');
    const option = screen.getByRole('group', {
      name: 'config.batch.timeout_ms',
    });
    expect(within(option).getByText('override')).toBeInTheDocument();
    expect(screen.getByLabelText('Batch timeout')).toHaveValue('200');
  });

  // An option running its own default is not an override, and must not carry
  // the marker that says it is.
  it('does not mark an option that is merely running its default', async () => {
    await renderOpenCard();

    await screen.findByText('Maximum records per batch');
    const option = screen.getByRole('group', {
      name: 'config.batch.max_records',
    });
    expect(within(option).queryByText('override')).not.toBeInTheDocument();
    expect(within(option).getByText('default')).toBeInTheDocument();
  });

  // chart is its own state: not a default, not a blank box. Folding it into
  // either tells the operator the wrong story about where the value came from.
  it('renders a chart-derived option as its own state and refuses the edit', async () => {
    await renderOpenCard();

    await screen.findByText('Kafka brokers');
    expect(screen.getByText('set by the deployment')).toBeInTheDocument();
    expect(screen.getByLabelText('Kafka brokers')).toBeDisabled();
  });

  it('never renders a secret value, only whether one is set', async () => {
    await renderOpenCard();

    await screen.findByText('Kafka SASL password');
    expect(screen.getByText('secret set')).toBeInTheDocument();
    expect(screen.getByLabelText('Kafka SASL password')).toHaveValue('');
  });

  // An open option takes any string, so its suggestions never close the box.
  it('offers the suggestions of an open option and sends the one picked', async () => {
    const user = userEvent.setup();
    const body: { current: Record<string, unknown> | null } = { current: null };
    server.use(capturePut(body));

    await renderOpenCard();

    const box = await screen.findByLabelText('Log format');
    expect(box).toHaveAttribute('role', 'combobox');
    expect(box).toHaveValue('');
    await user.click(box);
    expect(await screen.findByTitle('json')).toBeInTheDocument();
    await user.click(await screen.findByTitle('text'));
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(() => expect(body.current).not.toBeNull());
    expect(body.current).toEqual({ changes: { 'config.log_format': 'text' } });
  });

  it('offers the list and keeps text typed that is none of its suggestions', async () => {
    const user = userEvent.setup();
    const body: { current: Record<string, unknown> | null } = { current: null };
    server.use(capturePut(body));

    await renderOpenCard();

    // A plain Input offers no list, so this fails if the AutoComplete is lost.
    const box = await screen.findByLabelText('Log format');
    await user.click(box);
    expect(await screen.findByTitle('json')).toBeInTheDocument();
    expect(screen.getByTitle('text')).toBeInTheDocument();

    await user.type(box, 'logfmt');
    expect(box).toHaveValue('logfmt');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(() => expect(body.current).not.toBeNull());
    expect(body.current).toEqual({
      changes: { 'config.log_format': 'logfmt' },
    });
  });

  it('renders a chart-set option with suggestions disabled', async () => {
    server.use(
      API_CONFIG_MOCKS.apps.config.get.success({
        service: SERVICE,
        instance: INSTANCE,
        mockedResponse: {
          etag: 'aaaaaaa1111',
          available: true,
          fields: [
            {
              path: 'config.sink.database',
              type: 'string',
              title: 'Sink database',
              description: 'Where the deployment writes.',
              secret: false,
              enum: null,
              suggestions: ['default', 'dfe'],
              default: null,
              value: 'dfe',
              provenance: 'chart',
              dial: null,
              protected: false,
              set: true,
            },
          ],
          unknown: [],
          custom: [],
        },
      }),
    );

    await renderOpenCard();

    const box = await screen.findByLabelText('Sink database');
    expect(box).toHaveAttribute('role', 'combobox');
    expect(box).toBeDisabled();
  });

  it('leaves a closed option as a select that offers only its members', async () => {
    await renderOpenCard();

    const level = await screen.findByLabelText('Log level');
    expect(level).toHaveAttribute('role', 'combobox');
    expect(level).toHaveAttribute('readonly');
  });

  // The failure this page exists to avoid: opening it and saving must not turn
  // a screenful of defaults into a screenful of overrides.
  it('has nothing to save until something is actually edited', async () => {
    await renderOpenCard();

    await screen.findByText('Log level');
    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeDisabled();
  });

  it('sends only the option that was edited, never the untouched defaults', async () => {
    const user = userEvent.setup();
    const body: { current: Record<string, unknown> | null } = { current: null };
    server.use(capturePut(body));

    await renderOpenCard();

    const input = await screen.findByLabelText('Maximum records per batch');
    await user.type(input, '250');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(() => expect(body.current).not.toBeNull());
    expect(body.current).toEqual({
      changes: { 'config.batch.max_records': 250 },
    });
  });

  it('guards the write with the revision it read', async () => {
    const user = userEvent.setup();
    let ifMatch: string | null = null;
    server.use(
      http.put(CONFIG_URL, ({ request }) => {
        ifMatch = request.headers.get('If-Match');
        return HttpResponse.json({ changed: true, commit_sha: 'ccc' });
      }),
    );

    await renderOpenCard();

    const input = await screen.findByLabelText('Maximum records per batch');
    await user.type(input, '7');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(() => expect(ifMatch).not.toBeNull(), { timeout: 15000 });
    expect(ifMatch).toBe('aaaaaaa1111');
  }, 20000);

  // A refusal the operator can act on: the reason lands on the box that caused
  // it, not as a sentence at the bottom of a page of forty options.
  it('shows a chart-set refusal against the option it refused', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.put.chartDerived({
        service: SERVICE,
        instance: INSTANCE,
        path: 'config.batch.max_records',
        message: 'the deployment sets this through kafka.mode',
      }),
    );

    await renderOpenCard();

    const input = await screen.findByLabelText('Maximum records per batch');
    await user.type(input, '250');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    const alert = await screen.findByRole('alert', {}, { timeout: 15000 });
    expect(alert).toHaveTextContent(
      'the deployment sets this through kafka.mode',
    );
  }, 20000);

  it('opens a closed section when a save refuses an option in it', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.put.chartDerived({
        service: SERVICE,
        instance: INSTANCE,
        path: 'config.batch.max_records',
        message: 'the deployment sets this through kafka.mode',
      }),
    );

    await renderOpenCard();
    await user.type(
      await screen.findByLabelText('Maximum records per batch'),
      '250',
    );
    const batch = screen.getByRole('button', { name: /^batch/ });
    await user.click(batch);
    expect(batch).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(
      () => expect(batch).toHaveAttribute('aria-expanded', 'true'),
      { timeout: 15000 },
    );
  }, 20000);

  it('shows a refused custom env key against that key', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.put.chartSetEnv({
        service: SERVICE,
        instance: INSTANCE,
        path: 'extraEnv.RUST_BACKTRACE',
        message: 'the dfe-loader chart sets RUST_BACKTRACE itself',
      }),
    );

    await renderOpenCard();

    const input = await screen.findByLabelText('extraEnv.RUST_BACKTRACE');
    await user.clear(input);
    await user.type(input, '0');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    const alert = await screen.findByRole('alert', {}, { timeout: 15000 });
    expect(alert).toHaveTextContent(
      'the dfe-loader chart sets RUST_BACKTRACE itself',
    );
  }, 20000);

  // A git write can fail for reasons no field can express. If the refusal names
  // a path that is not on screen, hanging it on that box would lose it, so it
  // has to fall back to the card.
  it('shows a refusal naming an off-screen path at card level rather than losing it', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.put.chartDerived({
        service: SERVICE,
        instance: INSTANCE,
        path: 'config.some.option.this.page.never.rendered',
        message: 'the deployment sets this through kafka.mode',
      }),
    );

    await renderOpenCard();

    const input = await screen.findByLabelText('Maximum records per batch');
    await user.type(input, '250');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    expect(
      await screen.findByText(
        'the deployment sets this through kafka.mode',
        {},
        { timeout: 15000 },
      ),
    ).toBeInTheDocument();
  }, 20000);

  // The write is a commit in the deploy repo, not a live change, so the result
  // must not read as though the app is already running the new value.
  it('reports a save as committed, with when the process will see it', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.put.success({
        service: SERVICE,
        instance: INSTANCE,
      }),
    );

    await renderOpenCard();

    const input = await screen.findByLabelText('Maximum records per batch');
    await user.type(input, '250');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    expect(
      await screen.findByText('Committed', {}, { timeout: 15000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Takes effect when the pod rolls'),
    ).toBeInTheDocument();
  }, 20000);

  it('says how a custom env key reaches the container when the engine explains it', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.put.success({
        service: SERVICE,
        instance: INSTANCE,
        mockedResponse: {
          changed: true,
          commit_sha: 'abc1234',
          auto_merged: true,
          review_required: false,
          pr_url: null,
          validation: null,
          reload: 'roll',
          custom_env: 'the app own chart renders extraEnv onto the container',
        },
      }),
    );

    await renderOpenCard();

    await user.clear(await screen.findByLabelText('extraEnv.RUST_BACKTRACE'));
    await user.type(screen.getByLabelText('extraEnv.RUST_BACKTRACE'), '0');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    expect(
      await screen.findByText(
        'the app own chart renders extraEnv onto the container',
        {},
        { timeout: 15000 },
      ),
    ).toBeInTheDocument();
  }, 20000);

  it('adds a custom env key beside the declared options', async () => {
    const user = userEvent.setup();
    const body: { current: Record<string, unknown> | null } = { current: null };
    server.use(capturePut(body));

    await renderOpenCard();

    const name = await screen.findByLabelText('New environment key');
    await user.type(name, 'EXTRA_KEY');
    await user.click(screen.getByRole('button', { name: 'Add key' }));

    await user.type(screen.getByLabelText('extraEnv.EXTRA_KEY'), 'yes');
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(() => expect(body.current).not.toBeNull());
    expect(body.current).toEqual({ changes: { 'extraEnv.EXTRA_KEY': 'yes' } });
  });

  // A custom key is the one thing on this surface that CAN be cleared: the
  // engine deletes the key when the write carries a null for it.
  it('removes a custom env key by sending a null for it', async () => {
    const user = userEvent.setup();
    const body: { current: Record<string, unknown> | null } = { current: null };
    server.use(capturePut(body));

    await renderOpenCard();

    await screen.findByText('RUST_BACKTRACE');
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save 1 change' }));

    await waitFor(() => expect(body.current).not.toBeNull());
    expect(body.current).toEqual({
      changes: { 'extraEnv.RUST_BACKTRACE': null },
    });
  });

  it('names the overlay keys the contract no longer declares', async () => {
    await renderOpenCard();

    expect(
      await screen.findByText(
        'Values in the deploy repo that the app does not declare',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('config.retired_option')).toBeInTheDocument();
  });

  // Not an empty field list: a deployment with no contract mounted says so.
  it('says so when the deployment has mounted no contract for the app', async () => {
    server.use(
      API_CONFIG_MOCKS.apps.config.get.unavailable({
        service: SERVICE,
        instance: INSTANCE,
      }),
    );

    renderCard();

    expect(
      await screen.findByText('No options are declared for this app'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Log level')).not.toBeInTheDocument();
  });

  it('reports a read that failed rather than rendering an empty form', async () => {
    server.use(
      http.get(CONFIG_URL, () =>
        HttpResponse.json(
          { title: 'Error', code: 'internal_error', detail: 'engine is down' },
          { status: 500 },
        ),
      ),
    );

    renderCard();

    expect(
      await screen.findByText("Could not read the app's options"),
    ).toBeInTheDocument();
  });
});

const TIMEOUT = 'config.batch.timeout_ms';
const RESET = 'Reset Batch timeout to its default';
const SASL = 'Reset Kafka SASL password to its default';
const group = (path: string) => screen.getByRole('group', { name: path });
const timeout = (over: Partial<TAppConfigField> = {}): TAppConfigField => ({
  path: TIMEOUT,
  type: 'integer',
  title: 'Batch timeout',
  description: '',
  secret: false,
  enum: null,
  default: 5000,
  value: 200,
  provenance: 'overlay',
  dial: null,
  protected: false,
  set: true,
  ...over,
});
const one = (field: TAppConfigField) => ({
  etag: 'aaaaaaa1111',
  available: true,
  fields: [field],
  unknown: [],
  custom: [],
});

describe('resetting an override', () => {
  it('removes the stored value, drops its draft and reads back as the default', async () => {
    const user = userEvent.setup();
    let stored = true;
    const sent = { paths: [] as string[], ifMatch: null as string | null };
    server.use(
      http.get(CONFIG_URL, () =>
        HttpResponse.json(
          one(
            stored
              ? timeout()
              : timeout({ provenance: 'default', value: 5000, set: false }),
          ),
        ),
      ),
      http.delete(CONFIG_URL, ({ request }) => {
        sent.paths = new URL(request.url).searchParams.getAll('path');
        sent.ifMatch = request.headers.get('If-Match');
        stored = false;
        return HttpResponse.json({ changed: true, commit_sha: 'abc1234' });
      }),
    );

    await renderOpenCard();
    await user.type(await screen.findByLabelText('Batch timeout'), '9');
    await user.click(screen.getByRole('button', { name: RESET }));
    expect(await screen.findByText(`${RESET}?`)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset' }));

    expect(await screen.findByText('Committed')).toBeInTheDocument();
    expect(sent).toEqual({ paths: [TIMEOUT], ifMatch: 'aaaaaaa1111' });
    await waitFor(() =>
      expect(within(group(TIMEOUT)).getByText('default')).toBeInTheDocument(),
    );
    const box = screen.getByLabelText('Batch timeout');
    expect(box).toHaveValue('');
    expect(box).toHaveAttribute('placeholder', '5000');
    expect(screen.queryByRole('button', { name: RESET })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeDisabled();
  });

  it('is offered on an override, a secret included, and on nothing else', async () => {
    await renderOpenCard();

    await screen.findByText('Batch timeout');
    const offered = screen.getAllByRole('button', { name: /^Reset / });
    expect(offered.map((b) => b.getAttribute('aria-label'))).toEqual([
      RESET,
      SASL,
    ]);
    for (const path of ['config.kafka.brokers', 'config.batch.max_records']) {
      expect(within(group(path)).queryByText('Reset')).toBeNull();
    }
  });

  it.each([
    ['on the option it names', TIMEOUT],
    ['on the card when the option is not on screen', 'config.gone'],
  ])('shows the engine refusal %s', async (_where, path) => {
    const user = userEvent.setup();
    const message = 'a credential sits beside this option';
    server.use(
      API_CONFIG_MOCKS.apps.config.delete.refused({
        service: SERVICE,
        instance: INSTANCE,
        path,
        message,
      }),
    );

    await renderOpenCard();
    await user.click(await screen.findByRole('button', { name: RESET }));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(within(group(TIMEOUT)).getByText('override')).toBeInTheDocument();
  });

  it('falls back to the plain card message for a stale revision that names no head to re-read', async () => {
    const user = userEvent.setup();
    const message = 'the deploy repo has moved on since this was read';
    server.use(
      API_CONFIG_MOCKS.apps.config.delete.refused({
        service: SERVICE,
        instance: INSTANCE,
        path: null,
        code: 'stale_etag',
        status: 412,
        message,
      }),
    );

    await renderOpenCard();
    await user.click(await screen.findByRole('button', { name: RESET }));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(within(group(TIMEOUT)).queryByRole('alert')).toBeNull();
    expect(within(group(TIMEOUT)).getByText('override')).toBeInTheDocument();
    expect(screen.getByLabelText('Batch timeout')).toHaveValue('200');
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup();
    let sent = 0;
    server.use(
      http.delete(CONFIG_URL, () => {
        sent += 1;
        return HttpResponse.json({ changed: true });
      }),
    );

    await renderOpenCard();
    await user.click(await screen.findByRole('button', { name: RESET }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(sent).toBe(0);
    expect(within(group(TIMEOUT)).getByText('override')).toBeInTheDocument();

    // The same confirmation, confirmed, does send one, so the zero was the cancel.
    await user.click(screen.getByRole('button', { name: RESET }));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(sent).toBe(1));
  });

  it.each([
    ['a secret says it has to be entered again', SASL, /Enter it again/, true],
    [
      'another option says it runs the default',
      RESET,
      /runs its default/,
      false,
    ],
  ])('%s', async (_what, name, wording, entersAgain) => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.config.delete.success({
        service: SERVICE,
        instance: INSTANCE,
      }),
    );

    await renderOpenCard();
    await user.click(await screen.findByRole('button', { name }));

    const confirm = await screen.findByText(wording);
    expect(confirm).toHaveTextContent(
      'Commits on confirm, with no Save needed',
    );
    expect(/Enter it again/.test(confirm.textContent ?? '')).toBe(entersAgain);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(await screen.findByText('Committed')).toBeInTheDocument();
  });

  it('holds every edit and reset until the read after a commit has landed', async () => {
    const user = userEvent.setup();
    let stored = true;
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(CONFIG_URL, async () => {
        if (!stored) await gate;
        return HttpResponse.json(one(timeout()));
      }),
      http.delete(CONFIG_URL, () => {
        stored = false;
        return HttpResponse.json({ changed: true, commit_sha: 'abc1234' });
      }),
    );

    await renderOpenCard();
    await user.click(await screen.findByRole('button', { name: RESET }));
    await user.click(await screen.findByRole('button', { name: 'Reset' }));

    // The committed result is up while the read behind it is held at the gate.
    expect(await screen.findByText('Committed')).toBeInTheDocument();
    expect(screen.getByLabelText('Batch timeout')).toBeDisabled();
    expect(screen.getByRole('button', { name: RESET })).toBeDisabled();
    release();
    await waitFor(() =>
      expect(screen.getByLabelText('Batch timeout')).toBeEnabled(),
    );
    expect(screen.getByRole('button', { name: RESET })).toBeEnabled();
  });
});

type TUser = ReturnType<typeof userEvent.setup>;

describe('a stale revision on a config write', () => {
  const HEAD = 'bbbbbbb2222222222222222222222222222222';
  const STALE = 'the deploy repo has moved on since this was read';

  it.each([
    [
      'save',
      '2009',
      async (user: TUser) => {
        await user.type(await screen.findByLabelText('Batch timeout'), '9');
        await user.click(screen.getByRole('button', { name: 'Save 1 change' }));
      },
    ],
    [
      'reset',
      '200',
      async (user: TUser) => {
        await user.click(await screen.findByRole('button', { name: RESET }));
        await user.click(await screen.findByRole('button', { name: 'Reset' }));
      },
    ],
  ])(
    'offers the re-read after a stale %s and keeps the option',
    async (_write, shown, act) => {
      const user = userEvent.setup();
      let reads = 0;
      const refuse = () =>
        HttpResponse.json(problem(412, 'stale_etag', STALE, { head: HEAD }), {
          status: 412,
        });
      server.use(
        http.get(CONFIG_URL, () => {
          reads += 1;
          return HttpResponse.json(one(timeout()));
        }),
        http.put(CONFIG_URL, refuse),
        http.delete(CONFIG_URL, refuse),
      );

      await renderOpenCard();
      await act(user);

      expect(
        await screen.findByText('Someone else changed this first'),
      ).toBeInTheDocument();
      expect(screen.getByText(/moved on to bbbbbbb/)).toBeInTheDocument();
      expect(screen.queryByText(STALE)).toBeNull();
      expect(within(group(TIMEOUT)).getByText('override')).toBeInTheDocument();
      expect(screen.getByLabelText('Batch timeout')).toHaveValue(shown);

      const before = reads;
      await user.click(screen.getByRole('button', { name: 'Reload latest' }));
      await waitFor(() => expect(reads).toBeGreaterThan(before));
      await waitFor(() =>
        expect(
          screen.queryByText('Someone else changed this first'),
        ).toBeNull(),
      );
      // A reset leaves the stored value, and a save leaves the edit to decide on.
      expect(screen.getByLabelText('Batch timeout')).toHaveValue(shown);
    },
  );
});
