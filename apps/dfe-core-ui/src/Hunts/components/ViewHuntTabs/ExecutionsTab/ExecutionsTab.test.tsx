import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { HyperdxPortProvider } from '@/core/contexts/HyperdxContext';
import { formatEpochSecondsLocal } from '@/core/helpers/date.helpers';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { THuntExecutionsResponse } from '@/Hunts/hooks/useFetchHuntExecutions/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ComponentProps } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ExecutionsTab } from '.';

const signedIn = (permissions: string[]) =>
  http.get('/api/v1/auth/me', () =>
    HttpResponse.json({ ...ADMIN_MOCKED_RESPONSE, permissions }),
  );

const server = setupServer(signedIn(['*']));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

type TExecution = THuntExecutionsResponse['items'][number];

type TAlert = NonNullable<TExecution['alert']>;

const FIRE = 1_764_201_600;
const EXECUTIONS_URL = API_CONFIG_MOCKS.hunts.huntExecutions.mockedUrl.replace(
  '{name}',
  ':name',
);

const completed: TExecution = {
  execution_id: 'hunt:2',
  fire: FIRE,
  status: 'completed',
  rows_returned: 1234,
  execution_time_ms: 2500,
  cost_window_minutes: 60,
  cost_estimate: { estimated_rows: 4000, band: 'ok', window_minutes: 60 },
};

const failed: TExecution = {
  execution_id: 'hunt:1',
  fire: FIRE - 600,
  status: 'failed',
  rows_returned: 0,
  error: 'Code: 241. memory limit',
  execution_time_ms: 120,
  cost_window_minutes: 0,
  cost_estimate: { band: 'unmeasured', window_minutes: 0 },
};

const serve = (all: TExecution[]) =>
  server.use(
    http.get(EXECUTIONS_URL, ({ request }) =>
      HttpResponse.json(pageOf(all, request)),
    ),
  );

const cardOf = (text: string) => {
  const card = screen.getByText(text).closest<HTMLElement>('.ant-card');
  if (!card) throw new Error(`no card holds ${text}`);
  return within(card);
};

describe('ExecutionsTab', () => {
  it('shows each fire with its status, rows, time, cost and error', async () => {
    serve([completed, failed]);
    const user = userEvent.setup();

    render(<ExecutionsTab name="hunt" />, { wrapper });

    await screen.findByText('completed');
    const done = cardOf('completed');
    expect(done.getByText(formatEpochSecondsLocal(FIRE))).toBeInTheDocument();
    expect(done.queryByText(String(FIRE))).not.toBeInTheDocument();
    expect(done.getByText('1234 rows returned in 2.5 s')).toBeInTheDocument();
    await user.hover(
      done.getByRole('button', {
        name: 'Cost Estimate: 4,000 rows in 60 min',
      }),
    );
    expect(
      await screen.findByText('Cost Estimate: 4,000 rows in 60 min'),
    ).toBeInTheDocument();

    const broken = cardOf('failed');
    expect(broken.getByText('0 rows returned in 120 ms')).toBeInTheDocument();
    const errorToggle = broken.getByRole('button', { name: /Error detail/ });
    expect(errorToggle).toHaveAttribute('aria-expanded', 'false');
    expect(
      broken
        .getByText('Code: 241. memory limit')
        .closest('[aria-hidden="true"]'),
    ).not.toBeNull();
    await user.click(errorToggle);
    expect(errorToggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      broken
        .getByText('Code: 241. memory limit')
        .closest('[aria-hidden="true"]'),
    ).toBeNull();
    await user.hover(
      broken.getByRole('button', { name: 'Cost Estimate: Not measured' }),
    );
    expect(
      await screen.findByText('Cost Estimate: Not measured'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /load more/i }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { nextPageFails: false, last: 51 },
    { nextPageFails: true, last: 50 },
  ])(
    'loads the next page from next_page_token (next page fails: $nextPageFails)',
    async ({ nextPageFails, last }) => {
      const all = Array.from({ length: 51 }, (_, index) => ({
        ...completed,
        execution_id: `hunt:${index}`,
        fire: FIRE - index * 600,
      }));
      server.use(
        http.get(EXECUTIONS_URL, ({ request }) => {
          const nextPage = new URL(request.url).searchParams.get('page_token');
          return nextPage && nextPageFails
            ? HttpResponse.json({ detail: 'down' }, { status: 503 })
            : HttpResponse.json(pageOf(all, request));
        }),
      );
      const user = userEvent.setup();

      render(<ExecutionsTab name="hunt" />, { wrapper });

      expect(await screen.findAllByText('completed')).toHaveLength(50);
      await user.click(screen.getByRole('button', { name: /load more/i }));

      if (nextPageFails) {
        // The rows already loaded stay, with the retry beside them.
        expect(
          await screen.findByText('The next executions could not be loaded'),
        ).toBeInTheDocument();
        expect(
          screen.getByRole('button', { name: /retry/i }),
        ).toBeInTheDocument();
      } else {
        expect(
          screen.queryByRole('button', { name: /load more/i }),
        ).not.toBeInTheDocument();
      }
      expect(await screen.findAllByText('completed')).toHaveLength(last);
    },
  );

  it.each([
    {
      state: 'waiting',
      label: 'Alert waiting',
      extra: {
        error: 'timed out',
        waiting_for: ['ops-slack'],
        next_try_time: FIRE + 60,
      },
      says: [
        'Last error: timed out',
        'Waiting for: ops-slack',
        `Next try: ${formatEpochSecondsLocal(FIRE + 60)}`,
      ],
    },
    { state: 'sent', label: 'Alert sent', extra: {}, says: [] },
    {
      state: 'failed',
      label: 'Alert failed',
      extra: { error: 'HTTP 404' },
      says: ['Last error: HTTP 404'],
    },
  ] satisfies {
    state: TAlert['state'];
    label: string;
    extra: Partial<TAlert>;
    says: string[];
  }[])(
    'tags a run whose alert is $state',
    async ({ state, label, extra, says }) => {
      const alert = { state, tries: 2, waiting_for: [], ...extra };
      serve([{ ...completed, alert }]);
      render(<ExecutionsTab name="hunt" />, { wrapper });

      (await screen.findByText(label)).focus();

      expect(await screen.findByText('Tries: 2')).toBeInTheDocument();
      for (const line of says) {
        expect(screen.getByText(line)).toBeInTheDocument();
      }
    },
  );

  it('shows no alert tag on a run that owed none', async () => {
    serve([{ ...completed, alert: null }]);
    render(<ExecutionsTab name="hunt" />, { wrapper });

    await screen.findByText('completed');
    expect(screen.queryByText(/^Alert /)).not.toBeInTheDocument();
  });

  it('says so when the hunt has never run', async () => {
    serve([]);

    render(<ExecutionsTab name="hunt" />, { wrapper });

    expect(
      await screen.findByText('No executions found for this hunt'),
    ).toBeInTheDocument();
  });

  it('reads the list again from its notice after a failed refresh', async () => {
    let down = false;
    server.use(
      http.get(EXECUTIONS_URL, ({ request }) =>
        down
          ? HttpResponse.json({ detail: 'down' }, { status: 503 })
          : HttpResponse.json(pageOf([completed], request)),
      ),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <ExecutionsTab name="hunt" />
      </QueryClientProvider>,
    );
    await screen.findByText('completed');

    down = true;
    await act(() => client.refetchQueries());
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByText('completed')).toBeInTheDocument();

    down = false;
    await user.click(retry);

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull(),
    );
  });

  it('shows the read error', async () => {
    server.use(
      http.get(EXECUTIONS_URL, () =>
        HttpResponse.json({ detail: 'down' }, { status: 503 }),
      ),
    );

    render(<ExecutionsTab name="hunt" />, { wrapper });

    expect(
      await screen.findByText('Error loading hunt executions'),
    ).toBeInTheDocument();
  });

  const runs = [5, 0, 7].map((rows_returned, index) => ({
    ...completed,
    execution_id: `hunt:${index}`,
    fire: FIRE - index * 600,
    rows_returned,
  }));

  const show = (
    name: string,
    searchUrl?: string,
    hunt?: ComponentProps<typeof ExecutionsTab>['hunt'],
  ) =>
    render(
      <HyperdxPortProvider url={searchUrl}>
        <ExecutionsTab name={name} hunt={hunt} />
      </HyperdxPortProvider>,
      { wrapper },
    );

  /** What the search page reads, which decodes `where` a second time. */
  const searched = (link: HTMLElement) => {
    const url = new URL(link.getAttribute('href')!, 'http://console.test');
    const params = Object.fromEntries(url.searchParams);
    return {
      path: url.pathname,
      ...params,
      where: decodeURIComponent(params.where!),
    };
  };

  it.each([
    {
      name: 'hunt',
      where: "hunt_name = 'hunt'",
      between: 'completed',
      since: FIRE - 600,
    },
    {
      name: "o'brien",
      where: "hunt_name = 'o\\'brien'",
      between: 'failed',
      since: FIRE - 1200,
    },
  ])(
    'links each run that wrote rows to its detections ($name, a $between run between)',
    async ({ name, where, between, since }) => {
      serve(runs.with(1, { ...runs[1]!, status: between }));
      show(name, 'http://hyperdx.test');

      const links = await screen.findAllByRole('link', {
        name: 'View detections',
      });

      const search = {
        path: '/observe/hunt-results',
        where,
        whereLanguage: 'sql',
        isLive: 'false',
      };
      expect(links.map(searched)).toEqual([
        { ...search, from: String(since * 1000), to: String(FIRE * 1000) },
        // No older run is listed, so the range opens a day before.
        {
          ...search,
          from: String((FIRE - 1200 - 86_400) * 1000),
          to: String((FIRE - 1200) * 1000),
        },
      ]);
    },
  );

  const rule = (target_table_name?: string) => ({
    rule_name: 'r',
    target_table_name,
    fault: '',
  });

  it.each([
    { writes: 'no named table', hunt: { rules: [rule()] }, links: 2 },
    {
      writes: 'detection',
      hunt: { global_target_table_name: 'detection' },
      links: 2,
    },
    {
      writes: 'detection in the data database',
      hunt: { global_target_table_name: 'dfe.detection' },
      links: 2,
    },
    {
      writes: 'detection in another database',
      hunt: { global_target_table_name: 'other.detection' },
      links: 0,
    },
    {
      writes: 'another table',
      hunt: { global_target_table_name: 'dfe.alerts', rules: [rule()] },
      links: 0,
    },
    {
      writes: 'another table by its rule',
      hunt: { rules: [rule('alerts')] },
      links: 0,
    },
    {
      writes: 'detection by one rule of two',
      hunt: {
        global_target_table_name: 'alerts',
        rules: [rule(), rule('detection')],
      },
      links: 2,
    },
    {
      writes: 'detection, read without system rights',
      hunt: { global_target_table_name: 'detection' },
      permissions: ['hunt:read', 'dashboard:read'],
      links: 2,
    },
    {
      writes: 'a qualified table the reader cannot check',
      hunt: { global_target_table_name: 'dfe.detection' },
      permissions: ['hunt:read', 'dashboard:read'],
      links: 0,
    },
  ])(
    'links to Detections for a hunt writing $writes: $links',
    async ({ hunt, links, permissions = ['*'] }) => {
      server.use(
        signedIn(permissions),
        http.get('/api/v1/system/settings', () =>
          HttpResponse.json({ clickhouse_data_database: 'dfe' }),
        ),
      );
      serve(runs);
      show('hunt', 'http://hyperdx.test', hunt);

      expect(await screen.findAllByText('completed')).toHaveLength(3);
      // The permissions and settings answer after the runs do.
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(screen.queryAllByRole('link')).toHaveLength(links);
    },
  );

  it.each([
    { without: 'Search', searchUrl: undefined, permissions: ['*'] },
    {
      without: 'dashboard_read',
      searchUrl: 'http://hyperdx.test',
      permissions: ['hunt:read'],
    },
  ])(
    'offers no detections link without $without',
    async ({ searchUrl, permissions }) => {
      server.use(signedIn(permissions));
      serve(runs);
      show('hunt', searchUrl);

      expect(await screen.findAllByText('completed')).toHaveLength(3);
      // The permissions answer after the runs do.
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    },
  );
});
