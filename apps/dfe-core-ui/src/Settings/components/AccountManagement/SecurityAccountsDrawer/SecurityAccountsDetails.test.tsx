import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { TAccountResetPasswordResponse } from '@/core/hooks/useAccountResetPassword/types';
import { TFetchSetupStatusResponse } from '@/core/hooks/useFetchSetupStatus/types';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { confirmReauth } from '@/core/utils/test-utils/confirmReauth';
import { TAccountDetailResponse } from '@/Settings/hooks/accounts/useFetchAccountDetail/types';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { SecurityAccountsDrawer } from '.';
import { SecurityAccountsDetails } from './SecurityAccountsDetails';

const ACCOUNT_URL = API_CONFIG_MOCKS.accounts.account.mockedUrl;
const RESET_URL = API_CONFIG_MOCKS.accounts.resetPassword.mockedUrl;
const NEW_PASSWORD = 'a-new-Passw0rd-for-tests';
const BACKSTOP = { timeout: 15_000 };

const account = (
  username: string,
  overrides: Partial<TAccountDetailResponse> = {},
): TAccountDetailResponse => ({
  username,
  oidc_id: '',
  oidc_type: '',
  admin: false,
  org_display_name: '',
  org_enabled: true,
  enabled: true,
  blocked: false,
  disabled_at: '',
  blocked_at: '',
  external: false,
  email_verified: false,
  identities: [],
  password_change_required: false,
  groups: ['dfe-admins'],
  created_at: '2026-10-14T00:00:00Z',
  updated_at: '2026-10-14T00:00:00Z',
  last_login_at: '',
  email: `${username}@dfe.local`,
  phone: '',
  name: '',
  org: '',
  ...overrides,
});

const status = (
  overrides: Partial<TFetchSetupStatusResponse> = {},
): TFetchSetupStatusResponse => ({
  initial_setup: {
    complete: true,
    current_step: null,
    steps: [],
    pending_steps: [],
    completed_steps: [],
    step_details: [],
  },
  oidc_providers: [],
  organisations: [],
  default_credentials: false,
  deploy_kind: 'kubernetes',
  credential_fetch_command: '',
  default_engine: 'MergeTree',
  default_ttl_days: 90,
  admin_username: 'admin',
  admin_retired: false,
  retire_admin_available: false,
  ...overrides,
});

const present = (detail: TAccountDetailResponse) =>
  http.get(ACCOUNT_URL.replace('{username}', detail.username), () =>
    HttpResponse.json(detail),
  );

const absent = (username: string) =>
  http.get(ACCOUNT_URL.replace('{username}', username), () =>
    HttpResponse.json(
      {
        title: 'Error',
        code: 'not_found',
        detail: `Account '${username}' not found`,
      },
      { status: 404 },
    ),
  );

const setupStatus = (overrides: Partial<TFetchSetupStatusResponse> = {}) =>
  API_CONFIG_MOCKS.auth.setupStatus.get.success({
    mockedResponse: status(overrides),
  });

// As the engine does, a reset without the caller's re-auth grant is refused.
const resetAnswer = (
  username: string,
  git: TAccountResetPasswordResponse['git'],
  seen: { username: string; body: unknown }[] = [],
) =>
  http.post(RESET_URL.replace('{username}', username), async ({ request }) => {
    if (!request.headers.get('X-DFE-Reauth')) {
      return HttpResponse.json(
        {
          title: 'Forbidden',
          code: 'reauth_required',
          detail: 'Confirm it is you',
        },
        { status: 403 },
      );
    }
    seen.push({ username, body: await request.json() });
    return HttpResponse.json({ message: 'password reset', git });
  });

const DIRECT_COMMIT = {
  enabled: true,
  auto_merge: false,
  committed: true,
  merged: true,
  pending: null,
};

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.auth.reauth.post.success(),
  API_CONFIG_MOCKS.recovery.tokens.get.success(),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withReactQuery()
  .withTheme()
  .withWrapper(({ children }) => <App>{children}</App>);

// The SectionCard root holds both the account's details and its action.
const card = async (name: string) =>
  (await screen.findByText(`${name}@dfe.local`, {}, BACKSTOP)).closest(
    'div.mb-4',
  ) as HTMLElement;

const resetThrough = async (username: string, { reauth = true } = {}) => {
  const user = userEvent.setup();
  const target = await card(username);
  await user.click(
    await within(target).findByRole(
      'button',
      { name: /Reset Password/ },
      BACKSTOP,
    ),
  );
  const dialog = await screen.findByRole('dialog', {}, BACKSTOP);
  await user.type(within(dialog).getByLabelText('New Password'), NEW_PASSWORD);
  await user.type(
    within(dialog).getByLabelText('Confirm Password'),
    NEW_PASSWORD,
  );
  await user.click(
    within(dialog).getByRole('button', { name: /Reset Password/ }),
  );
  // The engine refuses the first try without a grant, so the reset asks for the caller's password.
  if (reauth) {
    await confirmReauth(user);
  }
  return dialog;
};

describe('SecurityAccountsDetails', () => {
  test('a gitops deployment lists both accounts, each with Reset Password and nothing else', async () => {
    server.use(
      setupStatus(),
      present(account('admin')),
      present(account('breakglass')),
    );

    render(<SecurityAccountsDetails />, { wrapper });

    for (const name of ['admin', 'breakglass']) {
      const target = await card(name);
      expect(
        await within(target).findByRole(
          'button',
          { name: /Reset Password/ },
          BACKSTOP,
        ),
      ).toBeEnabled();
    }
    expect(screen.queryByRole('button', { name: /Rotate/ })).toBeNull();
  });

  test('without gitops it lists the admin alone, with no error and no empty notice', async () => {
    server.use(setupStatus(), present(account('admin')), absent('breakglass'));

    render(<SecurityAccountsDetails />, { wrapper });

    await card('admin');
    await waitFor(() =>
      expect(screen.queryByText('Loading security accounts...')).toBeNull(),
    );
    expect(screen.queryByText('breakglass@dfe.local')).toBeNull();
    expect(screen.queryByText(/no admin or break-glass account/)).toBeNull();
    expect(screen.queryByText(/not found/)).toBeNull();
  });

  test('finds a renamed admin by the name the engine gives', async () => {
    server.use(
      setupStatus({ admin_username: 'installer' }),
      present(account('installer')),
      absent('breakglass'),
    );

    render(<SecurityAccountsDetails />, { wrapper });

    expect(await card('installer')).toBeTruthy();
  });

  test('a retired admin stays listed, marked Retired, with the reset disabled', async () => {
    server.use(
      setupStatus({ admin_retired: true }),
      present(account('admin', { enabled: false })),
      present(account('breakglass')),
    );

    render(<SecurityAccountsDetails />, { wrapper });

    const target = await card('admin');
    expect(within(target).getByText('Retired')).toBeInTheDocument();
    const reset = within(target).getByRole('button', {
      name: /Reset Password/,
    });
    expect(reset).toBeDisabled();
    // A disabled button takes no focus, so the reason has to be on screen.
    expect(reset).toHaveAccessibleDescription(
      'This account is retired and cannot sign in, so there is nothing to reset.',
    );
    expect(within(target).getByText(/nothing to reset/)).toBeVisible();
    expect(
      within(await card('breakglass')).getByRole('button', {
        name: /Reset Password/,
      }),
    ).toBeEnabled();
  });

  test('never comes up empty: with neither account it says how to get one back', async () => {
    server.use(setupStatus(), absent('admin'), absent('breakglass'));

    render(<SecurityAccountsDetails />, { wrapper });

    expect(
      await screen.findByText(
        'This deployment has no admin or break-glass account',
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /set DFE_ENGINE_AUTH_LOCAL_ADMIN_PASSWORD for the engine/,
      ),
    ).toBeInTheDocument();
  });

  test('an engine failure is shown rather than an empty panel', async () => {
    server.use(
      setupStatus(),
      http.get(ACCOUNT_URL.replace('{username}', 'admin'), () =>
        HttpResponse.json(
          {
            title: 'Error',
            code: 'internal',
            detail: 'The account store is unreachable.',
          },
          { status: 500 },
        ),
      ),
      absent('breakglass'),
    );

    render(<SecurityAccountsDetails />, { wrapper });

    expect(
      await screen.findByText(
        'The account store is unreachable.',
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no admin or break-glass account/)).toBeNull();
  });

  test.each(['admin', 'breakglass'])(
    'resets %s through its own reset endpoint and closes once committed',
    async (username) => {
      const seen: { username: string; body: unknown }[] = [];
      server.use(
        setupStatus(),
        present(account('admin')),
        present(account('breakglass')),
        resetAnswer(username, DIRECT_COMMIT, seen),
      );

      render(<SecurityAccountsDetails />, { wrapper });
      await resetThrough(username);

      await waitFor(
        () =>
          expect(seen).toEqual([
            { username, body: { new_password: NEW_PASSWORD } },
          ]),
        BACKSTOP,
      );
      expect(
        await screen.findByText(
          `${username} password reset successfully`,
          {},
          BACKSTOP,
        ),
      ).toBeInTheDocument();
    },
  );

  test('on a review deployment it shows the pull request to merge', async () => {
    server.use(
      setupStatus(),
      present(account('admin')),
      present(account('breakglass')),
      resetAnswer('breakglass', {
        enabled: true,
        auto_merge: false,
        committed: true,
        merged: false,
        pending: {
          pr_url: 'https://forge.example/deploy/pulls/9',
          command: null,
          branch: 'dfe/governance/account-breakglass/abc',
        },
      }),
    );

    render(<SecurityAccountsDetails />, { wrapper });
    await resetThrough('breakglass');

    expect(
      await screen.findByText(
        'Merge the review to keep this password',
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review' }),
    ).toHaveAttribute('href', 'https://forge.example/deploy/pulls/9');
  });

  test('on a review deployment with no forge it shows the merge command', async () => {
    const command =
      'git fetch && git switch main && git merge --no-ff dfe/governance/account-admin/abc && git push';
    server.use(
      setupStatus(),
      present(account('admin')),
      absent('breakglass'),
      resetAnswer('admin', {
        enabled: true,
        auto_merge: false,
        committed: true,
        merged: false,
        pending: {
          pr_url: null,
          command,
          branch: 'dfe/governance/account-admin/abc',
        },
      }),
    );

    render(<SecurityAccountsDetails />, { wrapper });
    await resetThrough('admin');

    // CopyCodeBlock wraps each word, so the command is the code element's text.
    const commandBlock = (_: string, element: Element | null) =>
      element?.tagName === 'CODE' && element.textContent === command;
    expect(
      await screen.findByText(commandBlock, {}, BACKSTOP),
    ).toBeInTheDocument();
  });

  test('shows the engine refusal in plain words inside the dialog', async () => {
    server.use(
      setupStatus(),
      present(account('admin')),
      absent('breakglass'),
      http.post(RESET_URL.replace('{username}', 'admin'), () =>
        HttpResponse.json(
          {
            title: 'Error',
            code: 'password_reused',
            detail:
              "The new password must differ from the account's current password and from the password it was last issued",
          },
          { status: 400 },
        ),
      ),
    );

    render(<SecurityAccountsDetails />, { wrapper });
    const dialog = await resetThrough('admin', { reauth: false });

    expect(
      await within(dialog).findByText(
        /must differ from the account's current password/,
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    // A refusal the engine answers without a grant shows with no password prompt.
    expect(screen.queryByLabelText('Your password')).not.toBeInTheDocument();
  });

  test('a deactivated admin that was not retired is not marked Retired', async () => {
    server.use(
      setupStatus(),
      present(account('admin', { enabled: false })),
      absent('breakglass'),
    );

    render(<SecurityAccountsDetails />, { wrapper });

    const target = await card('admin');
    expect(within(target).queryByText('Retired')).toBeNull();
    const reset = within(target).getByRole('button', {
      name: /Reset Password/,
    });
    expect(reset).toBeDisabled();
    expect(reset).toHaveAccessibleDescription(
      'This account is deactivated. Reactivate it first.',
    );
  });

  test('with the setup status unread it reads no admin account by guess', async () => {
    server.use(
      http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, () =>
        HttpResponse.json({ title: 'Error', detail: 'No' }, { status: 503 }),
      ),
      present(account('admin')),
      present(account('breakglass')),
    );

    render(<SecurityAccountsDetails />, { wrapper });

    await card('breakglass');
    await waitFor(() =>
      expect(screen.queryByText('Loading security accounts...')).toBeNull(),
    );
    expect(
      await screen.findByRole('button', { name: 'Retry' }, BACKSTOP),
    ).toBeInTheDocument();
    expect(screen.queryByText('admin@dfe.local')).toBeNull();
    expect(screen.queryByText(/no admin or break-glass account/)).toBeNull();
  });

  test('the drawer stays open while a token set is being issued', async () => {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      setupStatus(),
      present(account('admin')),
      absent('breakglass'),
      API_CONFIG_MOCKS.recovery.tokens.get.success({ issued: 0 }),
      http.post(API_CONFIG_MOCKS.recovery.tokens.mockedUrl, async () => {
        await released;
        return HttpResponse.json(
          { title: 'Error', detail: 'Not issued' },
          { status: 503 },
        );
      }),
    );
    render(<SecurityAccountsDrawer />, { wrapper });
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole(
        'button',
        { name: /Manage Security Accounts/ },
        BACKSTOP,
      ),
    );
    const issue = await screen.findByRole(
      'button',
      { name: 'Issue recovery tokens' },
      BACKSTOP,
    );
    await waitFor(() => expect(issue).toBeEnabled());
    await user.click(issue);
    await confirmReauth(user);

    const close = document.querySelector('[data-drawer-close]') as Element;
    await waitFor(() => expect(close).toBeDisabled());
    await user.keyboard('{Escape}');
    expect(screen.getByText('Recovery tokens')).toBeVisible();

    release();
    await waitFor(() => expect(close).toBeEnabled());
  });
});
