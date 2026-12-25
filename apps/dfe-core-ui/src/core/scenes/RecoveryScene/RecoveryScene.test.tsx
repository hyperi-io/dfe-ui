import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { signOut } from 'next-auth/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { RecoveryScene } from '.';

const ADMIN = API_CONFIG_MOCKS.recovery.admin;
const PASSWORD = 'a-new-Passw0rd-for-tests';

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.clearAllMocks();
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery().withTheme();

const submit = async (username: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Username'), username);
  await user.type(screen.getByLabelText('New Password'), PASSWORD);
  await user.type(screen.getByLabelText('Confirm Password'), PASSWORD);
  await user.click(
    screen.getByRole('button', { name: 'Create or reset admin' }),
  );
  return user;
};

describe('RecoveryScene', () => {
  test('makes the admin, then signs out to a login that says to use it', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(ADMIN.mockedUrl, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ username: 'ops', action: 'created' });
      }),
    );
    render(<RecoveryScene />, { wrapper });

    await submit('ops');

    await waitFor(() =>
      expect(signOut).toHaveBeenCalledWith({
        callbackUrl: '/login?notice=admin-recovered',
      }),
    );
    expect(bodies).toEqual([{ username: 'ops', password: PASSWORD }]);
  });

  test('shows why the engine refused the account and stays signed in', async () => {
    server.use(
      ADMIN.post.error(409, 'not_a_local_admin', "'bob' is not a local admin."),
    );
    render(<RecoveryScene />, { wrapper });

    await submit('bob');

    expect(
      await screen.findByText("'bob' is not a local admin."),
    ).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  test('offers nothing but the form and a way out', () => {
    render(<RecoveryScene />, { wrapper });

    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(expect.arrayContaining(['Sign out', 'Create or reset admin']));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
