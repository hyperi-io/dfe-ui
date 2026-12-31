import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CloneHuntModal } from '@/Hunts/components/CloneHuntModal';
import { CreateHuntDrawer } from '@/Hunts/components/CreateHuntDrawer';
import { DeleteHuntModal } from '@/Hunts/components/DeleteHuntModal';
import { UpdateHuntDrawer } from '@/Hunts/components/UpdateHuntDrawer';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { useToggleHuntEnabled } from '@/Hunts/hooks/useToggleHuntEnabled';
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

const nav = vi.hoisted(() => ({ select: vi.fn(), done: vi.fn() }));
vi.mock('@/Hunts/contexts/ListHuntsContext', () => ({
  useListHuntsContext: () => ({
    setSelectedHuntName: nav.select,
    data: { items: [] },
  }),
}));
// The form needs the app shell, and only what it submits matters here.
vi.mock('@/Hunts/components/CreateUpdateHuntForm', () => ({
  CreateUpdateHuntForm: ({
    onFinish,
  }: {
    onFinish: (values: object) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onFinish({
          name: 'windows_audit',
          display_name: 'Windows audit',
          cron: ['*/5 * * * *'],
          log_buffer: 60,
          customers: ['acme'],
          rules: ['brute_force'],
          enabled: true,
        })
      }
    >
      Save hunt
    </button>
  ),
}));

const hunt: THuntDetailResponse = {
  name: 'windows_audit',
  display_name: 'Windows audit',
  cron: '*/5 * * * *',
  log_buffer: 60,
  global_target_table_name: 'alerts',
  global_source_table_name: 'windows_audit',
  customers: ['acme'],
  rules: [{ rule_name: 'brute_force', fault: '' }],
  enabled: true,
  auto_disabled_reason: '',
  error: '',
};

const PR = 'https://github.com/acme/deploy/pull/7';
const HELD = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };
const collection = API_CONFIG_MOCKS.hunts.default.mockedUrl;
const member = API_CONFIG_MOCKS.hunts.hunt.mockedUrl.replace(
  '{name}',
  hunt.name,
);

const ToggleHunt = () => {
  const { label, toggle } = useToggleHuntEnabled({
    hunt,
    onSuccess: nav.done,
  });
  return (
    <button type="button" onClick={toggle}>
      {label}
    </button>
  );
};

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

const press = async (...names: (string | RegExp)[]) => {
  const user = userEvent.setup();
  for (const name of names) {
    await user.click(await screen.findByRole('button', { name }));
  }
};

// Nothing tells the console when a held hunt merges, so a new one is only said to have been sent.
const NEW_HUNT = 'It appears in Hunts once a reviewer accepts it.';

const writes = [
  {
    write: 'create',
    element: <CreateHuntDrawer />,
    presses: [/Add Hunt/, 'Save hunt'],
    title: 'Windows audit was sent for review',
    detail: NEW_HUNT,
  },
  {
    write: 'clone',
    element: <CloneHuntModal hunt={hunt} onSuccess={nav.done} />,
    presses: ['Clone Windows audit', 'Clone'],
    title: 'Copy: Windows audit was sent for review',
    detail: NEW_HUNT,
  },
  {
    write: 'edit',
    element: <UpdateHuntDrawer hunt={hunt} onSuccess={nav.done} />,
    presses: [/Edit Hunt/, 'Save hunt'],
    title: 'Windows audit is waiting for review',
    detail:
      'The change is saved for review. The hunt in use stays as it was until a reviewer accepts it.',
  },
  {
    write: 'delete',
    element: <DeleteHuntModal hunt={hunt} onSuccess={nav.done} />,
    presses: ['Delete Windows audit', 'Delete'],
    title: 'Windows audit is waiting for review',
    detail:
      'The delete is saved for review. The hunt stays listed until a reviewer accepts it. Its alert destinations stay, so delete any that no other hunt uses once the hunt is gone.',
  },
  {
    write: 'disable',
    element: <ToggleHunt />,
    presses: ['Disable Hunt'],
    title: 'Windows audit is waiting for review',
    detail:
      'The change is saved for review. The hunt keeps running until a reviewer accepts it.',
  },
];

describe('a hunt write held for review', () => {
  it.each(writes)(
    'says a $write is waiting and treats nothing as done',
    async ({ element, presses, title, detail }) => {
      const answer = async ({ request }: { request: Request }) => {
        const body = (await request.json()) as { display_name?: string };
        return HttpResponse.json(
          { ...hunt, display_name: body.display_name },
          { headers: HELD },
        );
      };
      server.use(
        http.post(collection, answer),
        http.put(member, answer),
        http.get(member, () => HttpResponse.json(hunt)),
        http.delete(
          member,
          () => new HttpResponse(null, { status: 204, headers: HELD }),
        ),
      );
      render(element, { wrapper });

      await press(...presses);

      expect(
        await screen.findByText(title, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      expect(nav.select).not.toHaveBeenCalled();
      expect(nav.done).not.toHaveBeenCalled();
      expect(
        screen.queryByText(/successfully| enabled$| disabled$/),
      ).toBeNull();
    },
  );
});

describe('the delete confirmation', () => {
  it('says which alert destinations go with the hunt', async () => {
    render(<DeleteHuntModal hunt={hunt} />, { wrapper });

    await press('Delete Windows audit');

    expect(
      await screen.findByText(/no other hunt uses are deleted with it/),
    ).toBeInTheDocument();
  });
});
