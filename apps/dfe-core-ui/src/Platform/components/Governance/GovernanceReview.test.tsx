import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CreateActionDrawer } from '@/Platform/components/Governance/Actions/CreateActionDrawer';
import { DeleteActionModal } from '@/Platform/components/Governance/Actions/DeleteActionModal';
import { CreatePolicyDrawer } from '@/Platform/components/Governance/Policies/CreatePolicyDrawer';
import { DeletePolicyModal } from '@/Platform/components/Governance/Policies/DeletePolicyModal';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const done = vi.fn();
const PR = 'https://github.com/acme/deploy/pull/7';
const HELD = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };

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

type User = ReturnType<typeof userEvent.setup>;

const press = async (user: User, name: string | RegExp) =>
  user.click(await screen.findByRole('button', { name }));

const fill = async (user: User, label: RegExp, value: string) =>
  user.type(await screen.findByLabelText(label), value);

const CREATED = 'It appears in the list once a reviewer accepts it.';
const DELETED =
  'The delete is saved for review. It stays listed until a reviewer accepts it.';

const writes: {
  write: string;
  element: ReactNode;
  submit: (user: User) => Promise<void>;
  title?: string;
  detail: string;
}[] = [
  {
    write: 'action create',
    element: <CreateActionDrawer />,
    submit: async (user) => {
      await press(user, /Add Action/);
      await fill(user, /^Name/, 'protect.prod');
      await fill(user, /^Description/, 'Protect prod');
      await fill(user, /^Required Action/, 'deploy_write');
      await press(user, 'Create Action');
    },
    title: 'protect.prod was sent for review',
    detail: CREATED,
  },
  {
    write: 'policy create',
    element: <CreatePolicyDrawer />,
    submit: async (user) => {
      await press(user, /Add Policy/);
      await fill(user, /^Name/, 'protect.prod');
      await fill(user, /^Description/, 'Protect prod');
      await user.click(await screen.findByRole('combobox'));
      await user.click(
        await screen.findByText('Protected', {
          selector: '.ant-select-item-option-content',
        }),
      );
      await press(user, 'Create Policy');
    },
    title: 'protect.prod was sent for review',
    detail: CREATED,
  },
  {
    write: 'action delete',
    element: <DeleteActionModal action_name="protect.prod" onSuccess={done} />,
    submit: async (user) => {
      await press(user, 'Delete protect.prod');
      await press(user, 'Delete');
    },
    detail: DELETED,
  },
  {
    write: 'policy delete',
    element: <DeletePolicyModal policy_name="protect.prod" onSuccess={done} />,
    submit: async (user) => {
      await press(user, 'Delete protect.prod');
      await press(user, 'Delete');
    },
    detail: DELETED,
  },
];

describe('a governance write held for review', () => {
  it.each(writes)(
    'says an $write is held and treats nothing as done',
    async ({
      element,
      submit,
      title = 'protect.prod is waiting for review',
      detail,
    }) => {
      const made = () =>
        HttpResponse.json(
          { name: 'protect.prod' },
          { status: 201, headers: HELD },
        );
      const gone = () => new HttpResponse(null, { status: 204, headers: HELD });
      server.use(
        http.post('/api/v1/governance/admin/*', made),
        http.delete('/api/v1/governance/admin/*', gone),
      );
      render(element, { wrapper });

      await submit(userEvent.setup());

      expect(
        await screen.findByText(title, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      expect(done).not.toHaveBeenCalled();
      expect(screen.queryByText(/successfully/)).toBeNull();
    },
  );
});
