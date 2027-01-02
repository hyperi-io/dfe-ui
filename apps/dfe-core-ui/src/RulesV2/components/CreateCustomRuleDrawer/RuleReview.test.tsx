import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CloneRuleModal } from '@/RulesV2/components/CloneRuleModal';
import { DeleteRuleModal } from '@/RulesV2/components/DeleteRuleModal';
import { UpdateRuleDrawer } from '@/RulesV2/components/UpdateRuleDrawer';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { RuleV2FeatureOn } from '@/RulesV2/scenes/CreateRule/RuleV2FeatureOn';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CreateCustomRuleDrawer } from '.';

const nav = vi.hoisted(() => ({ push: vi.fn(), select: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/rules',
}));
vi.mock('@/RulesV2/contexts/ListRulesContextV2', () => ({
  useListRulesContext: () => ({ setSelectedRuleName: nav.select }),
}));
// The form's editors need the app shell, and only what it submits matters here.
vi.mock('@/core/components/CreateUpdateRuleFormV2', () => ({
  CreateUpdateRuleForm: ({
    onFinish,
  }: {
    onFinish: (values: object) => void;
  }) => (
    <button
      type="button"
      onClick={() => onFinish({ name: 'brute_force', user_sql: '1' })}
    >
      Save rule
    </button>
  ),
}));

const PR = 'https://github.com/acme/deploy/pull/7';
const HELD = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };
const NEW_RULE = 'It appears in Rules once a reviewer accepts it.';
const SENT = 'Brute force was sent for review';
const IN_USE = 'The rule in use stays as it was until a reviewer accepts it.';

const rule: TRuleDetail = {
  name: 'brute_force',
  display_name: 'Brute force',
  severity: 'high',
  where_clause: '1',
  cel_filter: '',
  original_sql: '1',
  created_at: '2026-01-01T00:00:00Z',
  associated_hunt_count: 0,
};

const collection = API_CONFIG_MOCKS.rulesV2.default.mockedUrl;
const member = API_CONFIG_MOCKS.rulesV2.rule.mockedUrl.replace(
  '{name}',
  rule.name,
);
const saved = () => HttpResponse.json({ rule }, { headers: HELD });

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.clearAllMocks();
});
afterAll(() => server.close());

const press = async (name: string) =>
  userEvent.click(
    await screen.findByRole('button', { name }, { timeout: 5000 }),
  );

const onSuccess = vi.fn();

describe('a rule write held for review', () => {
  it.each([
    {
      write: 'a create from the drawer',
      ui: <CreateCustomRuleDrawer onSuccess={onSuccess} />,
      handler: http.post(collection, saved),
      presses: ['Add Custom Rule', 'Save rule'],
      detail: NEW_RULE,
      title: SENT,
    },
    {
      write: 'a create from the create page',
      ui: <RuleV2FeatureOn />,
      handler: http.post(collection, saved),
      presses: ['Save rule'],
      detail: NEW_RULE,
      title: SENT,
    },
    {
      write: 'a clone',
      ui: <CloneRuleModal rule={rule} onSuccess={onSuccess} />,
      handler: http.post(collection, () =>
        HttpResponse.json(
          { rule: { ...rule, name: 'brute_force_copy' } },
          { headers: HELD },
        ),
      ),
      presses: ['Clone Brute force', 'Clone'],
      detail: NEW_RULE,
      title: 'brute_force_copy was sent for review',
    },
    {
      write: 'an edit',
      ui: <UpdateRuleDrawer rule={rule} />,
      handler: [
        http.get(member, () => HttpResponse.json(rule)),
        http.put(member, saved),
      ],
      presses: ['Edit Rule', 'Save rule'],
      detail: `The change is saved for review. ${IN_USE}`,
    },
    {
      write: 'a delete',
      ui: <DeleteRuleModal rule={rule} onSuccess={onSuccess} />,
      handler: http.delete(
        member,
        () => new HttpResponse(null, { status: 204, headers: HELD }),
      ),
      presses: ['Delete Brute force', 'Delete'],
      detail: `The delete is saved for review. ${IN_USE}`,
    },
  ])(
    'says so after $write, opens no rule and outlives its opener',
    async ({ ui, handler, presses, detail, title = SENT }) => {
      server.use(...[handler].flat());
      const { rerender } = render(ui, { wrapper });

      for (const name of presses) await press(name);

      expect(
        await screen.findByText(title, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      expect(onSuccess).not.toHaveBeenCalled();
      expect(nav.select).not.toHaveBeenCalled();
      expect(nav.push).not.toHaveBeenCalledWith(
        expect.stringContaining('name='),
      );

      rerender(<></>);
      expect(screen.getByText(title)).toBeInTheDocument();
    },
  );
});
