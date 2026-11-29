import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { problem } from '@/core/utils/test-utils/problem';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ScalingCard } from '.';
import { server } from './ScalingCard.mocks';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const renderCard = () =>
  render(<ScalingCard service="dfe-receiver" instance="default" />, {
    wrapper,
  });

describe('ScalingCard', () => {
  it('shows both axes on one surface', async () => {
    renderCard();

    expect(await screen.findByText('Horizontal')).toBeInTheDocument();
    expect(screen.getByText('Vertical')).toBeInTheDocument();
    expect(screen.getByText('Minimum replicas')).toBeInTheDocument();
    expect(screen.getByText('Maximum replicas')).toBeInTheDocument();
    expect(screen.getByText('CPU request')).toBeInTheDocument();
    expect(screen.getByText('Memory limit')).toBeInTheDocument();
  });

  it('names the deploy target the dials belong to', async () => {
    renderCard();

    expect(
      await screen.findByText('Deploy target: kubernetes'),
    ).toBeInTheDocument();
  });

  // The ScaledObject owns the count while KEDA is on, so the control is dead
  // until it is switched off.
  it('disables the fixed count while KEDA is on', async () => {
    renderCard();

    expect(await screen.findByText('Fixed replica count')).toBeInTheDocument();
    expect(screen.getByLabelText('Fixed replica count')).toBeDisabled();
  });

  it('leaves the fixed count usable when the flag is merely unset', async () => {
    server.use(
      API_CONFIG_MOCKS.apps.scaling.get.success({
        service: 'dfe-receiver',
        instance: 'default',
        mockedResponse: {
          supported: true,
          reason: '',
          deploy_target: 'kubernetes',
          replica_count: null,
          min_replicas: null,
          max_replicas: null,
          keda_enabled: null,
          cpu_request: null,
          memory_request: null,
          cpu_limit: null,
          memory_limit: null,
        },
      }),
    );

    renderCard();

    await waitFor(() =>
      expect(screen.getByLabelText('Fixed replica count')).toBeEnabled(),
    );
  });

  it('enables the fixed count, and the range instead, when KEDA is off', async () => {
    server.use(
      API_CONFIG_MOCKS.apps.scaling.get.kedaOff({
        service: 'dfe-receiver',
        instance: 'default',
      }),
    );

    renderCard();

    await waitFor(() =>
      expect(screen.getByLabelText('Fixed replica count')).toBeEnabled(),
    );
    expect(screen.getByLabelText('Minimum replicas')).toBeDisabled();
    expect(screen.getByLabelText('Maximum replicas')).toBeDisabled();
  });

  // An unset flag is not "off": both engine guards refuse a count unless KEDA
  // is explicitly false, so the count must not depend on the operator having
  // toggled a switch that already looks off.
  it('pairs the count with an explicit keda_enabled false when the flag is unset', async () => {
    const user = userEvent.setup();
    let body: Record<string, unknown> | null = null;
    server.use(
      API_CONFIG_MOCKS.apps.scaling.get.success({
        service: 'dfe-receiver',
        instance: 'default',
        mockedResponse: {
          supported: true,
          reason: '',
          deploy_target: 'kubernetes',
          replica_count: null,
          min_replicas: null,
          max_replicas: null,
          keda_enabled: null,
          cpu_request: null,
          memory_request: null,
          cpu_limit: null,
          memory_limit: null,
        },
      }),
      http.put(
        '/api/v1/apps/dfe-receiver/default/scaling',
        async ({ request }) => {
          body = (await request.json()) as Record<string, unknown>;
          return HttpResponse.json({
            changed: true,
            commit_sha: 'abc1234',
            auto_merged: true,
            review_required: false,
            pr_url: null,
            validation: null,
            reload: 'roll',
          });
        },
      ),
    );

    renderCard();

    const count = await screen.findByLabelText('Fixed replica count');
    await waitFor(() => expect(count).toBeEnabled());
    await user.type(count, '2');
    await user.click(screen.getByRole('button', { name: 'Commit dials' }));

    await waitFor(() => expect(body).not.toBeNull());
    expect(body).toMatchObject({ keda_enabled: false, replica_count: 2 });
  });

  it('sends the switch and the count in one request', async () => {
    const user = userEvent.setup();
    let body: Record<string, unknown> | null = null;
    server.use(
      API_CONFIG_MOCKS.apps.scaling.get.kedaOff({
        service: 'dfe-receiver',
        instance: 'default',
        replicaCount: null,
      }),
      http.put(
        '/api/v1/apps/dfe-receiver/default/scaling',
        async ({ request }) => {
          body = (await request.json()) as Record<string, unknown>;
          return HttpResponse.json({
            changed: true,
            commit_sha: 'abc1234',
            auto_merged: true,
            review_required: false,
            pr_url: null,
            validation: null,
            reload: 'roll',
          });
        },
      ),
    );

    renderCard();

    const count = await screen.findByLabelText('Fixed replica count');
    await waitFor(() => expect(count).toBeEnabled());
    await user.type(count, '4');
    await user.click(screen.getByRole('button', { name: 'Commit dials' }));

    await waitFor(() => expect(body).not.toBeNull());
    expect(body).toMatchObject({ keda_enabled: false, replica_count: 4 });
  });

  it('guards the write with the revision it read', async () => {
    const user = userEvent.setup();
    let ifMatch: string | null = null;
    server.use(
      http.put('/api/v1/apps/dfe-receiver/default/scaling', ({ request }) => {
        ifMatch = request.headers.get('If-Match');
        return HttpResponse.json({ changed: true, commit_sha: 'ccc' });
      }),
    );

    renderCard();

    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Commit dials' },
        { timeout: 15000 },
      ),
    );

    await waitFor(() => expect(ifMatch).not.toBeNull(), { timeout: 15000 });
    expect(ifMatch).toBe('aaaaaaa1111');
    // Test timeout above the 15s backstop, or the test dies before it fires.
  }, 20000);

  // A stale revision is recoverable, so it must not read as a plain failure.
  it('offers the re-read when the write is refused for a stale revision', async () => {
    const user = userEvent.setup();
    server.use(
      API_CONFIG_MOCKS.apps.scaling.put.staleRevision({
        service: 'dfe-receiver',
        instance: 'default',
      }),
    );

    renderCard();

    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Commit dials' },
        { timeout: 15000 },
      ),
    );

    expect(
      await screen.findByText(
        'Someone else changed this first',
        {},
        { timeout: 15000 },
      ),
    ).toBeInTheDocument();
    // The revision to retry against, so the operator is not told to guess.
    expect(
      screen.getByText(/moved on to bbbbbbb/, { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Reload latest' }),
    ).toBeInTheDocument();
  }, 20000);

  it('re-reads on demand so the retry carries the current revision', async () => {
    const user = userEvent.setup();
    let reads = 0;
    const sent: (string | null)[] = [];
    server.use(
      http.get('/api/v1/apps/dfe-receiver/default/scaling', () => {
        reads += 1;
        return HttpResponse.json({
          supported: true,
          reason: '',
          deploy_target: 'kubernetes',
          etag: reads === 1 ? 'aaaaaaa1111' : 'bbbbbbb2222',
          replica_count: null,
          min_replicas: 1,
          max_replicas: 10,
          keda_enabled: true,
          cpu_request: null,
          memory_request: null,
          cpu_limit: null,
          memory_limit: null,
        });
      }),
      http.put('/api/v1/apps/dfe-receiver/default/scaling', ({ request }) => {
        sent.push(request.headers.get('If-Match'));
        return HttpResponse.json(
          {
            title: 'Error',
            code: 'conflict',
            detail: 'base revision is stale',
            errors: [],
            current: 'aaaaaaa1111',
            head: 'bbbbbbb2222',
          },
          { status: 409 },
        );
      }),
    );

    renderCard();

    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Commit dials' },
        { timeout: 15000 },
      ),
    );
    await screen.findByText(
      'Someone else changed this first',
      {},
      { timeout: 15000 },
    );
    expect(sent).toEqual(['aaaaaaa1111']);

    await user.click(screen.getByRole('button', { name: 'Reload latest' }));
    await waitFor(() => expect(reads).toBe(2), { timeout: 15000 });

    await user.click(screen.getByRole('button', { name: 'Commit dials' }));

    await waitFor(() => expect(sent).toHaveLength(2), { timeout: 15000 });
    expect(sent[1]).toBe('bbbbbbb2222');
  }, 20000);

  // The engine answers a stale scaling commit with a 409 conflict. The edit must
  // survive the re-read the notice offers.
  it('keeps an edited dial through the re-read after a stale commit, and refreshes the rest', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get('/api/v1/apps/dfe-receiver/default/scaling', () => {
        reads += 1;
        return HttpResponse.json({
          supported: true,
          reason: '',
          deploy_target: 'kubernetes',
          etag: reads === 1 ? 'aaaaaaa1111' : 'bbbbbbb2222',
          replica_count: null,
          min_replicas: 1,
          max_replicas: reads === 1 ? 10 : 20,
          keda_enabled: true,
          cpu_request: null,
          memory_request: null,
          cpu_limit: null,
          memory_limit: reads === 1 ? null : '1Gi',
        });
      }),
      http.put('/api/v1/apps/dfe-receiver/default/scaling', () =>
        HttpResponse.json(
          problem(409, 'conflict', 'base revision is stale', {
            current: 'aaaaaaa1111',
            head: 'bbbbbbb2222',
          }),
          { status: 409 },
        ),
      ),
    );

    renderCard();

    const cpu = await screen.findByLabelText(
      'CPU request',
      {},
      { timeout: 15000 },
    );
    await user.type(cpu, '750m');
    await user.click(screen.getByRole('button', { name: 'Commit dials' }));
    await screen.findByText(
      'Someone else changed this first',
      {},
      { timeout: 15000 },
    );

    expect(
      screen.getByText(
        'An unsaved change stays in the form after Reload latest.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reload latest' }));
    await waitFor(() => expect(reads).toBe(2), { timeout: 15000 });
    await waitFor(
      () => expect(screen.getByLabelText('Memory limit')).toHaveValue('1Gi'),
      { timeout: 15000 },
    );

    expect(screen.getByLabelText('CPU request')).toHaveValue('750m');
    expect(screen.getByLabelText('Maximum replicas')).toHaveValue('20');
    expect(
      screen.queryByText('Someone else changed this first'),
    ).not.toBeInTheDocument();
  }, 30000);

  it('shows the reason instead of dials when the deploy target refuses', async () => {
    server.use(
      API_CONFIG_MOCKS.apps.scaling.get.unsupported({
        service: 'dfe-receiver',
        instance: 'default',
      }),
    );

    renderCard();

    expect(
      await screen.findByText('Scaling dials do not apply here'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Compose has no KEDA/, { exact: false }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Minimum replicas')).not.toBeInTheDocument();
    });
  });
});
