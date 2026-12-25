import { CreateCustomRuleDrawer } from '@/core/components/CreateCustomRuleDrawer';
import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CloneRuleModal } from '@/Rules/components/CloneRuleModal';
import { DeleteRuleModal } from '@/Rules/components/DeleteRuleModal';
import { TRuleDetail } from '@/Rules/hooks/useFetchRuleDetail/types';
import { CreateRuleScene } from '@/Rules/scenes/CreateRule';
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
import { UpdateRuleDrawer } from '.';

const nav = vi.hoisted(() => ({ push: vi.fn(), select: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/rulesv1',
}));
vi.mock('@/core/contexts/ListRulesContext', () => ({
  useListRulesContext: () => ({ setSelectedRuleName: nav.select }),
}));
// The form's editors need the app shell, and only what it submits matters here.
vi.mock('@/core/components/CreateUpdateRuleForm', async () => {
  const { ResponseModal } =
    await import('@/core/components/CreateUpdateRuleForm/ResponseModal');
  const Form = ({ onFinish }: { onFinish: (values: object) => void }) => (
    <button
      type="button"
      onClick={() => onFinish({ name: 'brute_force', user_sql: '1' })}
    >
      Save rule
    </button>
  );
  return {
    CreateUpdateRuleForm: Object.assign(Form, { ResponseModal }),
    DEFAULT_ESTIMATE_COST: false,
  };
});

const PR = 'https://github.com/acme/deploy/pull/7';
const HELD = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };
const NEW_RULE = 'It appears in Rules once a reviewer accepts it.';
const SENT = 'Brute force was sent for review';
const IN_USE = 'The rule in use stays as it was until a reviewer accepts it.';

const rule: TRuleDetail = {
  name: 'brute_force',
  display_name: 'Brute force',
  severity: 'high',
  source: 'main',
  source_db: 'dfe',
  source_table: 'events',
  where_clause: '1',
  cel_filter: '',
  original_sql: '1',
  hunt_name: '',
  created_at: '2026-01-01T00:00:00Z',
};

const collection = API_CONFIG_MOCKS.rules.default.mockedUrl;
const member = API_CONFIG_MOCKS.rules.rule.mockedUrl.replace(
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

describe('a rule write held for review, on the first Rules pages', () => {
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
      ui: <CreateRuleScene />,
      handler: http.post(collection, saved),
      presses: ['Save rule'],
      detail: NEW_RULE,
      title: SENT,
      dialog: true,
    },
    {
      write: 'a clone',
      ui: <CloneRuleModal rule={rule} onSuccess={onSuccess} />,
      handler: http.post(collection, saved),
      presses: ['Clone Brute force', 'Clone'],
      detail: NEW_RULE,
      title: SENT,
    },
    {
      write: 'an edit',
      ui: <UpdateRuleDrawer rule={rule} />,
      handler: http.put(member, saved),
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
    'says so after $write, and opens no rule',
    async ({
      ui,
      handler,
      presses,
      detail,
      dialog,
      title = 'Brute force is waiting for review',
    }) => {
      server.use(handler);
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

      // A dialog closes with its page, a notice does not.
      if (dialog) return;
      rerender(<></>);
      expect(screen.getByText(title)).toBeInTheDocument();
    },
  );
});
