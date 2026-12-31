import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CreateActionDrawer } from '@/Platform/components/Governance/Actions/CreateActionDrawer';
import { DeleteActionModal } from '@/Platform/components/Governance/Actions/DeleteActionModal';
import { InvokeActionDrawer } from '@/Platform/components/Governance/Actions/InvokeActionDrawer';
import { CreatePolicyDrawer } from '@/Platform/components/Governance/Policies/CreatePolicyDrawer';
import { DeletePolicyModal } from '@/Platform/components/Governance/Policies/DeletePolicyModal';
import { render, screen, waitFor } from '@testing-library/react';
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

// The editor needs the ace global, which jsdom lacks.
vi.mock('@/core/components/AceEditor', () => ({ AceEditor: () => null }));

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
  title: string;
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
      await user.type(
        await screen.findByRole('combobox'),
        'helmvars:*:replicas{{Enter}}',
      );
      await press(user, 'Create Policy');
    },
    title: 'protect.prod was sent for review',
    detail: CREATED,
  },
  {
    write: 'action delete',
    title: 'Action protect.prod is waiting for review',
    element: <DeleteActionModal action_name="protect.prod" onSuccess={done} />,
    submit: async (user) => {
      await press(user, 'Delete protect.prod');
      await press(user, 'Delete');
    },
    detail: DELETED,
  },
  {
    write: 'policy delete',
    title: 'Policy protect.prod is waiting for review',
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
    async ({ element, submit, title, detail }) => {
      const made = () =>
        HttpResponse.json(
          { name: 'protect.prod' },
          { status: 201, headers: HELD },
        );
      const gone = () => new HttpResponse(null, { status: 204, headers: HELD });
      server.use(
        http.get('/api/v1/governance/:kind', () =>
          HttpResponse.json({ items: [] }),
        ),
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

describe('creating a governance action', () => {
  it('refuses a name in use, sends an object value and locks the drawer', async () => {
    let sent: unknown;
    let answer: () => void = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.get('/api/v1/governance/actions', () =>
        HttpResponse.json({ items: ['taken'] }),
      ),
      http.post('/api/v1/governance/admin/actions', async ({ request }) => {
        sent = await request.json();
        await answered;
        return HttpResponse.json({ name: 'fresh' }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    render(<CreateActionDrawer />, { wrapper });

    await press(user, /Add Action/);
    await fill(user, /^Name/, 'taken');
    await fill(user, /^Description/, 'Unset the replicas');
    await fill(user, /^Required Action/, 'deploy_write');
    await press(user, /Add Change/);
    await fill(user, /^Class/, 'helmvars');
    await fill(user, /^Path/, 'replicas');
    await user.type(screen.getAllByLabelText(/^Name/)[1], 'loader');
    await fill(user, /^Value/, '{{"$unset": true}');
    await press(user, 'Create Action');

    expect(
      await screen.findByText('An action named taken already exists'),
    ).toBeInTheDocument();
    expect(sent).toBeUndefined();

    await user.clear(screen.getAllByLabelText(/^Name/)[0]);
    await user.type(screen.getAllByLabelText(/^Name/)[0], 'fresh');
    await press(user, 'Create Action');

    await waitFor(() =>
      expect(sent).toMatchObject({ changes: [{ value: { $unset: true } }] }),
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    expect(screen.getByLabelText(/^Description/)).toBeDisabled();
    answer();
  });
});

describe('invoking a governance action', () => {
  const needs = 'action:invoke:loader';

  it.each([
    { permissions: ['governance:write'], enabled: false },
    { permissions: [needs], enabled: true },
  ])(
    'is offered to $permissions: $enabled, and names what it hides',
    async ({ permissions, enabled }) => {
      server.use(
        http.get('/api/v1/auth/me', () => HttpResponse.json({ permissions })),
        http.get('/api/v1/governance/actions/roll', () =>
          HttpResponse.json({ name: 'roll', required_action: needs }),
        ),
        http.post('/api/v1/governance/actions/roll/invoke', () =>
          HttpResponse.json({ diff: null, not_shown: ['helmvars:secret'] }),
        ),
      );
      const user = userEvent.setup();
      render(<InvokeActionDrawer name="roll" />, { wrapper });
      const button = await screen.findByRole('button', {
        name: /Invoke Action/,
      });

      if (!enabled) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(button).toBeDisabled();
        return;
      }
      await waitFor(() => expect(button).toBeEnabled());
      await user.click(button);
      expect(await screen.findByText(/helmvars:secret/)).toBeInTheDocument();
    },
  );
});
