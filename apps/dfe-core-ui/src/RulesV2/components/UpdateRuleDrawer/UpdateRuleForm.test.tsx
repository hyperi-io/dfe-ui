import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { UpdateRuleForm } from './UpdateRuleForm';

// Ace's beautify extension reads a global that only the app shell sets.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: ({
    value,
    onChange,
  }: {
    value?: string;
    onChange?: (value: string) => void;
  }) => (
    <textarea
      aria-label="SQL text"
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

const server = setupServer();
const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const rule: TRuleDetail = {
  name: 'brute_force',
  display_name: 'Brute force',
  severity: 'high',
  where_clause: 'failures > 5',
  cel_filter: null,
  match: null,
  original_sql: '',
  created_at: '2026-01-01T00:00:00Z',
  associated_hunt_count: 0,
};

const ruleUrl = API_CONFIG_MOCKS.rulesV2.rule.mockedUrl.replace(
  '{name}',
  rule.name,
);

const SEARCH_SQL = 'SELECT * FROM logs.auth WHERE failures > 5';

describe('UpdateRuleForm', () => {
  test.each([
    [
      'SQL from Search',
      { original_sql: SEARCH_SQL, source_type: 'hyperdx' as const },
      SEARCH_SQL,
      'hyperdx',
    ],
    ['a WHERE fragment', {}, 'failures > 5', 'raw'],
  ])(
    'opens %s in the SQL editor and saves it as SQL',
    async (_, source, userSql, type) => {
      let sent: Record<string, unknown> = {};
      server.use(
        http.get(ruleUrl, () => HttpResponse.json({ ...rule, ...source })),
        http.put(ruleUrl, async ({ request }) => {
          sent = (await request.json()) as Record<string, unknown>;
          return HttpResponse.json({ rule });
        }),
      );

      render(<UpdateRuleForm rule={{ ...rule, ...source }} />, { wrapper });

      expect(screen.getByRole('radio', { name: 'SQL' })).toBeChecked();
      await userEvent.click(
        screen.getByRole('button', { name: 'Update Rule' }),
      );

      await waitFor(() =>
        expect(sent).toMatchObject({ user_sql: userSql, source_type: type }),
      );
      expect(sent.match ?? null).toBeNull();

      await userEvent.type(screen.getByLabelText('SQL text'), '0');
      await userEvent.click(
        screen.getByRole('button', { name: 'Update Rule' }),
      );
      await waitFor(() => expect(sent.user_sql).toMatch(/failures > 50$/));
      expect(sent.source_type).toBe('raw');
    },
  );

  test.each([
    ['another edit landed', { severity: 'low' }, 0],
    ['only its hunt count moved', { associated_hunt_count: 3 }, 1],
  ])('reads the rule again before a save: %s', async (_, since, writes) => {
    let sent = 0;
    server.use(
      http.get(ruleUrl, () => HttpResponse.json({ ...rule, ...since })),
      http.put(ruleUrl, () => {
        sent += 1;
        return HttpResponse.json({ rule });
      }),
    );
    const onSuccess = vi.fn();
    render(<UpdateRuleForm rule={rule} onSuccess={onSuccess} />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: 'Update Rule' }));

    if (writes) await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    else {
      expect(
        await screen.findByText(/changed since you opened it/),
      ).toBeInTheDocument();
    }
    expect(sent).toBe(writes);
  });
});
