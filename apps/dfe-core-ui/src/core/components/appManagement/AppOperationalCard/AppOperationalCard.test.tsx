import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { HyperdxPortProvider } from '@/core/contexts/HyperdxContext';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { onlineManager } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AppOperationalCard } from '.';
import { COMPONENT, meWith, server } from './AppOperationalCard.mocks';
import { TArgoSync } from './ArgoSyncStatus';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const statusOf = (
  reporting: boolean | null,
  sync?: TArgoSync | null,
  telemetryUnavailable: string | null = null,
  startCommand: string | null = null,
  lastSeenEpoch: number | null = null,
) =>
  API_CONFIG_MOCKS.apps.status.get.success({
    ...COMPONENT,
    mockedResponse: {
      telemetry_name: 'dfe-ui',
      reporting,
      telemetry_unavailable: telemetryUnavailable,
      start_command: startCommand,
      last_seen_epoch: lastSeenEpoch,
      started_epoch: null,
      uptime_seconds: null,
      ...(sync === undefined ? {} : { sync }),
    },
  });

describe('AppOperationalCard start command', () => {
  it.each([
    { command: 'make apply SERVICES=dfe-fetcher-edge', shown: true },
    { command: null, shown: false },
  ])('shows the command $command: $shown', async ({ command, shown }) => {
    server.use(statusOf(false, undefined, null, command));

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(await screen.findByText('not reporting')).toBeInTheDocument();
    const title = 'Nothing is reporting from this instance yet';
    expect(screen.queryAllByText(title)).toHaveLength(shown ? 1 : 0);
    // CopyCodeBlock renders each word in its own element.
    const code = document.querySelector('pre code');
    expect(code?.textContent ?? null).toBe(command);
  });
});

describe('AppOperationalCard start notice', () => {
  const COMMAND = 'make apply SERVICES=dfe-fetcher-edge';

  it('says an app that reported before has stopped', async () => {
    server.use(statusOf(false, undefined, null, COMMAND, 1_700_000_000));

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(
      await screen.findByText('This instance has stopped reporting'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/yet/)).not.toBeInTheDocument();
  });

  it('reads the status again until the app reports, then stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    let usageReads = 0;
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/status')) reads += 1;
      if (request.url.includes('/metrics')) usageReads += 1;
    });
    server.use(statusOf(false, undefined, null, COMMAND));
    render(<AppOperationalCard {...COMPONENT} />, { wrapper });
    expect(await screen.findByText('not reporting')).toBeInTheDocument();

    await waitFor(() => expect(usageReads).toBe(3));
    server.use(statusOf(true));
    await vi.advanceTimersByTimeAsync(30_000);

    expect(await screen.findByText('reporting')).toBeInTheDocument();
    // Metrics, series and totals are each read again.
    await waitFor(() => expect(usageReads).toBe(6));
    const settled = reads;
    await vi.advanceTimersByTimeAsync(90_000);
    expect(reads).toBe(settled);
    server.events.removeAllListeners();
  });
});

const UNREADABLE = 'the telemetry tables could not be read';

describe('AppOperationalCard reporting tag', () => {
  it.each([
    {
      reporting: true,
      shown: 'reporting',
      hidden: ['not reporting', 'no telemetry'],
    },
    {
      reporting: false,
      shown: 'not reporting',
      hidden: ['reporting', 'no telemetry'],
    },
    {
      reporting: null,
      shown: 'no telemetry',
      hidden: ['reporting', 'not reporting', 'telemetry unavailable'],
    },
    {
      reporting: null,
      unavailable: UNREADABLE,
      shown: 'telemetry unavailable',
      hidden: ['reporting', 'not reporting', 'no telemetry'],
    },
  ])(
    'reads reporting=$reporting, unavailable=$unavailable as "$shown"',
    async ({ reporting, unavailable, shown, hidden }) => {
      server.use(statusOf(reporting, undefined, unavailable));
      const user = userEvent.setup();

      render(<AppOperationalCard {...COMPONENT} />, { wrapper });

      const tag = await screen.findByText(shown);
      hidden.forEach((text) =>
        expect(screen.queryByText(text)).not.toBeInTheDocument(),
      );
      if (unavailable) {
        await user.hover(tag);
        expect(await screen.findByText(unavailable)).toBeInTheDocument();
      }
    },
  );
});

const SERIES_REASON = 'the resource table could not be read';
const TOTALS_REASON = 'the counter table could not be read';
const EMPTY_USAGE = 'Nothing reported in this range';
const seriesDown = API_CONFIG_MOCKS.apps.metricsSeries.get.unavailable({
  ...COMPONENT,
  detail: SERIES_REASON,
});
const totalsDown = API_CONFIG_MOCKS.apps.metricsTotals.get.unavailable({
  ...COMPONENT,
  detail: TOTALS_REASON,
});

describe('AppOperationalCard usage', () => {
  it.each([
    {
      failed: 'both reads',
      handlers: [seriesDown, totalsDown],
      title: 'Usage is not available',
      reason: `${SERIES_REASON}. ${TOTALS_REASON}`,
    },
    {
      failed: 'the series read',
      handlers: [seriesDown],
      title: 'Resources are not available',
      reason: SERIES_REASON,
    },
    {
      failed: 'the totals read',
      handlers: [totalsDown],
      title: 'Totals are not available',
      reason: TOTALS_REASON,
    },
  ])(
    'says it could not be read when $failed failed',
    async ({ handlers, title, reason }) => {
      server.use(statusOf(true), ...handlers);

      render(<AppOperationalCard {...COMPONENT} />, { wrapper });

      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(screen.getByText(reason)).toBeInTheDocument();
      expect(screen.queryByText(EMPTY_USAGE)).not.toBeInTheDocument();
    },
  );

  it('says nothing was reported when both reads answer empty', async () => {
    server.use(
      statusOf(true),
      API_CONFIG_MOCKS.apps.metricsTotals.get.success({
        ...COMPONENT,
        mockedResponse: {
          telemetry_name: 'dfe-ui',
          window_seconds: 3600,
          totals: {},
        },
      }),
    );

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(await screen.findByText(EMPTY_USAGE)).toBeInTheDocument();
    expect(screen.queryByText(/not available/)).not.toBeInTheDocument();
  });
});

const totalsOf = (records: number) =>
  API_CONFIG_MOCKS.apps.metricsTotals.get.success({
    ...COMPONENT,
    mockedResponse: {
      telemetry_name: 'dfe-ui',
      window_seconds: 3600,
      totals: { records_processed_total: records },
    },
  });

describe('AppOperationalCard reads that lag or fail', () => {
  it('keeps the last status and metrics, saying so, when a later read fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(statusOf(true));
    render(<AppOperationalCard {...COMPONENT} live />, { wrapper });
    expect(await screen.findByText('reporting')).toBeInTheDocument();

    server.use(
      API_CONFIG_MOCKS.apps.status.get.unavailable(COMPONENT),
      http.get('*/metrics', () => new HttpResponse(null, { status: 503 })),
    );
    await vi.advanceTimersByTimeAsync(30_000);

    expect(
      await screen.findByText('Showing the last status read'),
    ).toBeInTheDocument();
    expect(screen.getByText('Showing the last metrics read')).toBeVisible();
    expect(screen.getByText('reporting')).toBeInTheDocument();

    server.use(statusOf(false));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const [retry] = screen.getAllByRole('button', { name: 'Try again' });
    await user.click(retry as HTMLElement);

    expect(await screen.findByText('not reporting')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('gives no verdict while the first status read is paused offline', async () => {
    onlineManager.setOnline(false);

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(screen.queryByText('not reporting')).not.toBeInTheDocument();
    onlineManager.setOnline(true);
  });

  it("drops the old range's numbers while the new range is read", async () => {
    server.use(statusOf(true), totalsOf(45_000));
    const user = userEvent.setup();
    render(<AppOperationalCard {...COMPONENT} />, { wrapper });
    expect(await screen.findByText(/45/)).toBeInTheDocument();

    server.use(
      http.get('*/metrics/totals', async () => {
        await delay('infinite');
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Usage range' }));
    await user.click(await screen.findByRole('menuitem', { name: /6 hours/i }));

    await waitFor(() =>
      expect(screen.queryByText(/45/)).not.toBeInTheDocument(),
    );
  });

  it.each([
    { permissions: ['dashboard:read'], links: 1 },
    { permissions: ['helmvars:read'], links: 0 },
  ])(
    'offers $links log link to a user with $permissions',
    async ({ permissions, links }) => {
      server.use(statusOf(true), meWith(permissions));

      render(
        <HyperdxPortProvider url="http://hyperdx.test">
          <AppOperationalCard {...COMPONENT} />
        </HyperdxPortProvider>,
        { wrapper },
      );

      await screen.findByText('reporting');
      // The permissions answer lands on its own, so let it.
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(screen.queryAllByText('View Logs')).toHaveLength(links);
    },
  );
});

const REVISION = '4b24b1f3c0ffee4b24b1f3c0ffee4b24b1f3c0ff';

const syncOf = (
  status: string,
  health: string,
  conditions: TArgoSync['conditions'] = [],
): TArgoSync => ({
  status,
  revision: REVISION,
  health: { status: health },
  conditions,
});

// What Argo CD 3.4 wrote on an Application it refused for its release name
const REFUSED_MESSAGE =
  'Failed to load target state: failed to generate manifest for source 1 of 1: rpc error: code = Unknown desc = failed to execute helm template command: failed running helm: `helm template . --name-template dfe-ui-default-an-instance-name-well-past-the-fifty-three-limit --namespace default --kube-version 1.37.0 <api versions removed> --include-crds` failed exit status 1: Error: release name "dfe-ui-default-an-instance-name-well-past-the-fifty-three-limit": invalid release name, must match regex ^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$ and the length must not be longer than 53';

const REFUSED: TArgoSync = {
  status: 'Unknown',
  revision: 'HEAD',
  health: { status: 'Healthy' },
  conditions: [
    {
      type: 'ComparisonError',
      message: REFUSED_MESSAGE,
    },
  ],
};

describe('AppOperationalCard Argo CD state', () => {
  it('shows the condition Argo wrote on an Application it refused', async () => {
    server.use(statusOf(true, REFUSED));

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(await screen.findByText('ComparisonError')).toBeInTheDocument();
    expect(screen.getByText(REFUSED_MESSAGE)).toBeInTheDocument();
    expect(screen.getByText('Sync unknown')).toBeInTheDocument();
    // Argo still reports Healthy on a refusal, which the card doesn't repeat
    expect(screen.getByText('Health unknown')).toBeInTheDocument();
    expect(screen.queryByText('Healthy')).not.toBeInTheDocument();
  });

  it.each([
    { sync: 'Synced', health: 'Healthy', shown: ['Synced', 'Healthy'] },
    {
      sync: 'OutOfSync',
      health: 'Progressing',
      shown: ['Out of sync', 'Progressing'],
    },
    {
      sync: 'OutOfSync',
      health: 'Degraded',
      shown: ['Out of sync', 'Degraded'],
    },
    { sync: 'Synced', health: 'Suspended', shown: ['Synced', 'Suspended'] },
    { sync: 'OutOfSync', health: 'Missing', shown: ['Out of sync', 'Missing'] },
    // Argo adds values over time, so one this UI has not met shows as written
    { sync: 'Synced', health: 'Archived', shown: ['Synced', 'Archived'] },
  ])('reads sync $sync and health $health', async ({ sync, health, shown }) => {
    server.use(statusOf(true, syncOf(sync, health)));

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(await screen.findByText('Argo CD')).toBeInTheDocument();
    shown.forEach((text) => expect(screen.getByText(text)).toBeInTheDocument());
    expect(
      screen.queryByRole('heading', { level: 3, name: /Error|Warning/ }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { name: 'sync is null', sync: null },
    { name: 'sync is absent', sync: undefined },
  ])('shows no Argo CD state when $name', async ({ sync }) => {
    server.use(statusOf(true, sync));

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(await screen.findByText('reporting')).toBeInTheDocument();
    expect(screen.queryByText('Argo CD')).not.toBeInTheDocument();
  });

  it('shows Argo CD state for an app that emits no telemetry', async () => {
    server.use(statusOf(null, syncOf('OutOfSync', 'Healthy')));

    render(<AppOperationalCard {...COMPONENT} />, { wrapper });

    expect(await screen.findByText('no telemetry')).toBeInTheDocument();
    expect(screen.getByText('Out of sync')).toBeInTheDocument();
  });

  it.each([
    { revision: REVISION, hint: 'revision 4b24b1f' },
    { revision: '1.4.2', hint: 'revision 1.4.2' },
    { revision: null, hint: 'no revision yet' },
  ])(
    'says which revision the sync state is for: $hint',
    async ({ revision, hint }) => {
      server.use(statusOf(true, { ...syncOf('Synced', 'Healthy'), revision }));
      const user = userEvent.setup();

      render(<AppOperationalCard {...COMPONENT} />, { wrapper });
      await user.hover(await screen.findByText('Synced'));

      expect(
        await screen.findByText(`Argo CD sync state, ${hint}`),
      ).toBeInTheDocument();
    },
  );
});
