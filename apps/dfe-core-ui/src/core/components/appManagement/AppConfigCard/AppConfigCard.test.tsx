import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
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
