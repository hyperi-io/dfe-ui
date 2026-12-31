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
  test.each(['created', 'reset'])(
    'signs out to a login that says the admin was %s',
    async (action) => {
      const bodies: unknown[] = [];
      server.use(
        http.post(ADMIN.mockedUrl, async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json({ username: 'ops', action });
        }),
      );
      render(<RecoveryScene />, { wrapper });

      await submit('ops');

      await waitFor(() =>
        expect(signOut).toHaveBeenCalledWith({
          callbackUrl: `/login?notice=admin-${action}`,
        }),
      );
      expect(bodies).toEqual([{ username: 'ops', password: PASSWORD }]);
    },
  );

  test('starts in the first field and says which accounts it cannot change', () => {
    render(<RecoveryScene />, { wrapper });

    expect(screen.getByLabelText('Username')).toHaveFocus();
    expect(
      screen.getByText(/admin and breakglass accounts can't be used here/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/used up once a name is accepted/),
    ).toBeInTheDocument();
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

  test('holds the form from the request on, and leaves the way out open', async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.post(ADMIN.mockedUrl, async () => {
        await answered;
        return HttpResponse.json({ username: 'ops', action: 'created' });
      }),
    );
    render(<RecoveryScene />, { wrapper });
    const username = screen.getByLabelText('Username');
    const signOutButton = screen.getByRole('button', { name: /Sign out/ });

    await submit('ops');

    await waitFor(() => expect(username).toBeDisabled());
    expect(signOutButton).toBeEnabled();
    answer();
    // The mocked sign-out never leaves the page, as a failed one does not.
    expect(
      await screen.findByText(/The admin ops is ready/),
    ).toBeInTheDocument();
    expect(username).toBeDisabled();
    expect(signOutButton).toBeEnabled();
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
