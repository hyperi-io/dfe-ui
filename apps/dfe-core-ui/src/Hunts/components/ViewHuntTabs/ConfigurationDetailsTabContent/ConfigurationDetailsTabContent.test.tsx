import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import {
  formatEpochSecondsAgo,
  formatEpochSecondsLocal,
} from '@/core/helpers/date.helpers';
import type { THuntListItem } from '@/core/hooks/useFetchInfiniteFilteredHunts/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { focusManager } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { AssociatedRulesTab } from '@/Hunts/components/ViewHuntTabs/AssociatedRulesTab';
import { ConfigurationDetailsTabContent } from '.';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

const listItem = (extra: Partial<THuntListItem> = {}) =>
  ({
    name: 'my_hunt',
    display_name: 'My Hunt',
    source_table: 'windows_audit',
    target_table: 'hunts',
    customer: 'org_a',
    cron: '0 * * * *',
    rules: [],
    running: false,
    too_aggressive: false,
    run_requested: false,
    enabled: true,
    auto_disabled_at: null,
    auto_disabled_reason: '',
    error: '',
    ...extra,
  }) satisfies THuntListItem;

const listing = (items: THuntListItem[]) =>
  server.use(
    http.get(API_CONFIG_MOCKS.hunts.default.mockedUrl, ({ request }) =>
      HttpResponse.json(pageOf(items, request)),
    ),
  );

// The value shown beside a label of the detail list.
const valueOf = (label: string) =>
  screen.getByText(label).nextElementSibling as HTMLElement;

const hunt = (cron: THuntDetailResponse['cron']): THuntDetailResponse => ({
  name: 'my_hunt',
  display_name: 'My Hunt',
  cron,
  log_buffer: 60,
  global_target_table_name: null,
  global_source_table_name: 'windows_audit',
  customers: ['org_a'],
  rules: [],
  customer_tenant_ids: {},
  checkpoint_timestamp_field: null,
  scheduling_mode: null,
  min_interval_seconds: null,
  explain_queries: null,
  enabled: true,
  auto_disabled_reason: '',
  error: '',
});

describe('ConfigurationDetailsTabContent cron', () => {
  beforeEach(() => listing([listItem()]));

  it.each([
    { case: 'a single expression', cron: '0 * * * *', shown: '0 * * * *' },
    {
      case: 'every expression of a list, apart',
      cron: ['0 * * * *', '0 0 * * *'],
      shown: '0 * * * *, 0 0 * * *',
    },
  ])('shows $case', ({ cron, shown }) => {
    render(<ConfigurationDetailsTabContent {...hunt(cron)} />, { wrapper });

    expect(screen.getByText(shown)).toBeInTheDocument();
  });

  it('shows None when the hunt has no expression', () => {
    render(<ConfigurationDetailsTabContent {...hunt([])} />, { wrapper });

    expect(screen.getAllByText('None').length).toBeGreaterThan(0);
  });
});

const RAN_AT = 1_790_516_564;
const RAN = `${formatEpochSecondsLocal(RAN_AT)}${formatEpochSecondsAgo(RAN_AT)}`;

describe('ConfigurationDetailsTabContent run state', () => {
  it.each([
    {
      case: 'a hunt that never ran',
      items: [listItem({ last_run: null, last_run_rows: null })],
      fired: 'Never run',
      rows: 'None',
      status: 'Idle',
    },
    {
      case: 'a hunt that ran',
      items: [listItem({ last_run: RAN_AT, last_run_rows: 1234 })],
      fired: RAN,
      rows: '1,234',
      status: 'Idle',
    },
    {
      case: 'a run that wrote no rows',
      items: [listItem({ last_run: RAN_AT, last_run_rows: 0 })],
      fired: RAN,
      rows: '0',
      status: 'Idle',
    },
    {
      case: 'a run that is queued',
      items: [
        listItem({ last_run: RAN_AT, last_run_rows: 5, run_requested: true }),
      ],
      fired: RAN,
      rows: '5',
      status: 'Run queued',
    },
    {
      case: 'a run that is going',
      items: [listItem({ last_run: null, running: true })],
      fired: 'Never run',
      rows: 'None',
      status: 'Running now',
    },
    {
      case: 'a hunt the list does not carry',
      items: [listItem({ name: 'someone_else' })],
      fired: 'Not available',
      rows: 'Not available',
      status: 'Not available',
    },
  ])('shows $case', async ({ items, fired, rows, status }) => {
    listing(items);
    render(<ConfigurationDetailsTabContent {...hunt('0 * * * *')} />, {
      wrapper,
    });

    await waitFor(() =>
      expect(valueOf('Last Fired:')).toHaveTextContent(fired),
    );
    expect(valueOf('Rows Written:')).toHaveTextContent(rows);
    expect(valueOf('Run Status:')).toHaveTextContent(status);
  });

  it('reads a time ahead of the viewer clock as just now, never as in the future', async () => {
    listing([listItem({ last_run: Math.floor(Date.now() / 1000) + 3600 })]);
    render(<ConfigurationDetailsTabContent {...hunt('0 * * * *')} />, {
      wrapper,
    });

    await waitFor(() =>
      expect(valueOf('Last Fired:')).toHaveTextContent('a few seconds ago'),
    );
    expect(valueOf('Last Fired:')).not.toHaveTextContent('in ');
  });

  it('shows a failed read as an error, apart from the muted None of an empty value', async () => {
    server.use(API_CONFIG_MOCKS.hunts.default.get.error({ status: 500 }));
    render(<ConfigurationDetailsTabContent {...hunt('0 * * * *')} />, {
      wrapper,
    });

    const failure = await screen.findByText('Could not read the run state');
    expect(failure).toHaveClass('text-error');
    expect(valueOf('Rows Written:')).not.toHaveTextContent('None');
  });

  it('keeps the last run state when it cannot be read again', async () => {
    listing([listItem({ last_run_rows: 1234 })]);
    render(<ConfigurationDetailsTabContent {...hunt('0 * * * *')} />, {
      wrapper,
    });
    expect(await screen.findByText('1,234')).toBeInTheDocument();
    server.use(API_CONFIG_MOCKS.hunts.default.get.error({ status: 500 }));
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    focusManager.setFocused(undefined);

    expect(await screen.findByText(/This is the last answer/)).toHaveClass(
      'text-error',
    );
    expect(screen.getByText('1,234')).toBeInTheDocument();
  });

  it.each(['Never run', 'None', 'Idle'])(
    'gives %s the faded foreground classes for light and dark',
    async (text) => {
      listing([listItem({ last_run: null, last_run_rows: null })]);
      render(<ConfigurationDetailsTabContent {...hunt('0 * * * *')} />, {
        wrapper,
      });

      // The run state arrives after the rule fields, which show their own None.
      await screen.findByText('Never run');
      const shown = screen.getAllByText(text);
      shown.forEach((element) => {
        expect(element).toHaveClass(
          'text-foreground/60',
          'dark:text-dark-foreground/60',
        );
      });
    },
  );
});

describe('ConfigurationDetailsTabContent next run', () => {
  it.each([
    {
      case: 'the coming run',
      item: listItem({ next_due: RAN_AT }),
      next: formatEpochSecondsLocal(RAN_AT),
    },
    {
      case: 'a hunt with no rate schedule',
      item: listItem({ next_due: null }),
      next: 'Not scheduled',
    },
    {
      case: 'a disabled hunt',
      item: listItem({ next_due: RAN_AT, enabled: false }),
      next: 'None while the hunt is off',
    },
  ])('shows $case', async ({ item, next }) => {
    listing([item]);
    render(<ConfigurationDetailsTabContent {...hunt('0 * * * *')} />, {
      wrapper,
    });

    await waitFor(() => expect(valueOf('Next Run:').textContent).toBe(next));
  });
});

describe('ConfigurationDetailsTabContent error', () => {
  const missing = 'No stored rule file for: brute_force';

  it.each([
    { case: 'as the run state has it', listed: missing, detail: '' },
    { case: 'as the detail has it', listed: '', detail: missing },
  ])('says why the hunt cannot fire $case', async ({ listed, detail }) => {
    listing([listItem({ error: listed })]);
    render(
      <ConfigurationDetailsTabContent {...hunt('0 * * * *')} error={detail} />,
      { wrapper },
    );

    await waitFor(() => expect(valueOf('Error:')).toHaveTextContent(missing));
  });
});

describe('ConfigurationDetailsTabContent rules', () => {
  it('names each by its title and links it by its file name', async () => {
    listing([listItem({ last_run: null, last_run_rows: null })]);
    const rules = [
      {
        rule_name: 'brute_force',
        display_name: 'Brute force',
        fault: 'no source table',
      },
      { rule_name: 'port_scan', display_name: null, fault: '' },
    ];
    render(
      <ConfigurationDetailsTabContent {...hunt('* * * * *')} rules={rules} />,
      { wrapper },
    );
    await screen.findByText('Never run');

    expect(
      screen
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Brute force', '/rules?name=brute_force'],
      ['port_scan', '/rules?name=port_scan'],
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Brute force: no source table',
    );
  });
});

describe('a rule the runner cannot place', () => {
  const fault = 'the rule names no source table the runner can read';
  const rules = [
    { rule_name: 'brute_force', fault },
    { rule_name: 'port_scan', fault: '' },
  ];

  it.each([
    {
      where: 'the hunt details',
      shown: (
        <ConfigurationDetailsTabContent {...hunt('* * * * *')} rules={rules} />
      ),
      words: `brute_force: ${fault}`,
    },
    {
      where: 'the associated rules',
      shown: <AssociatedRulesTab rules={rules} />,
      words: fault,
    },
  ])("warns in the engine's words on $where", ({ shown, words }) => {
    listing([listItem()]);
    render(shown, { wrapper });

    const warnings = screen.getAllByRole('alert');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toHaveTextContent(words);
  });
});
