import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import type { TAuthMeResponse } from '@/core/hooks/useAuthMe/types';
import type { TFetchSetupStatusResponse } from '@/core/hooks/useFetchSetupStatus/types';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { focusManager } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { readPendingReview, savePendingReview } from './pendingReviewStorage';

const { replace } = vi.hoisted(() => ({
  replace: vi.fn(),
}));

vi.mock('@/core/utils/navigation', () => ({
  navigateWithReload: replace,
}));

const { ChangePasswordScene } = await import('.');
const signOut = vi.mocked((await import('next-auth/react')).signOut);

const ADMIN = 'admin';
const COMMAND =
  'git fetch && git switch main && git merge --no-ff dfe/governance/admin/1a2b3c4d && git push';
// CopyCodeBlock renders each token in its own element, so match the whole block's text.
const commandBlock = (_: string, element: Element | null) =>
  element?.tagName === 'CODE' && element.textContent === COMMAND;
const PR_URL = 'https://forge.example/pr/7';

type TBreakGlass = NonNullable<TFetchSetupStatusResponse['break_glass']>;

const SETTLED: TBreakGlass = {
  enabled: true,
  auto_merge: false,
  committed: true,
  merged: true,
  pending: null,
};
// A review holds the change, and the engine's clone names no branch for it.
const UNMERGED: TBreakGlass = { ...SETTLED, merged: false };
const BRANCH = 'dfe/governance/admin/1a2b3c4d';
const OLDER = 'dfe/governance/admin/older';
const heldOn = (pending: TBreakGlass['pending']): TBreakGlass => ({
  ...UNMERGED,
  pending,
});

const me = (passwordChangeRequired: boolean) =>
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: {
      org_id: '',
      user_id: ADMIN,
      roles: [],
      permissions: [],
      groups: [],
      external: false,
      blocked: false,
      disabled_at: '',
      blocked_at: '',
      password_change_required: passwordChangeRequired,
      hyperdx_role: 'string',
      hyperdx_identity: 'string',
    } satisfies TAuthMeResponse,
  });

const setupStatus = (breakGlass: TBreakGlass, admin = ADMIN) =>
  API_CONFIG_MOCKS.auth.setupStatus.get.success({
    mockedResponse: {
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
      break_glass: breakGlass,
      default_credentials: false,
      deploy_kind: 'local',
      credential_fetch_command: '',
      default_engine: 'MergeTree',
      default_ttl_days: 90,
      admin_username: admin,
      admin_retired: false,
      retire_admin_available: false,
    },
  });

// The first visit: an account on an issued password, nothing under review.
const server = setupServer(me(true), setupStatus(SETTLED));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

const ISSUED_PASSWORD = 'the-password-issued';
const NEW_PASSWORD = 'a-password-of-my-own';
const SIGN_IN_AGAIN = { callbackUrl: '/login?notice=password-changed' };

const submit = async (password = NEW_PASSWORD, confirm = password) => {
  const user = userEvent.setup();
  render(<ChangePasswordScene />, { wrapper });
  await user.type(
    await screen.findByLabelText('Current Password'),
    ISSUED_PASSWORD,
  );
  await user.type(screen.getByLabelText('New Password'), password);
  await user.type(screen.getByLabelText('Confirm Password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Set password' }));
};

// Answers the change and keeps the body the console sent.
const recordChange = (sent: { body?: unknown }) =>
  server.use(
    http.post(
      API_CONFIG_MOCKS.accounts.resetCurrentUserPassword.mockedUrl,
      async ({ request }) => {
        sent.body = await request.json();
        return HttpResponse.json({
          message: 'password reset',
          git: {
            enabled: false,
            committed: false,
            auto_merge: false,
            merged: false,
          },
        });
      },
    ),
  );

const refuseCurrentPassword = () =>
  server.use(
    http.post(
      API_CONFIG_MOCKS.accounts.resetCurrentUserPassword.mockedUrl,
      () =>
        HttpResponse.json(
          {
            title: 'Error',
            code: 'invalid_current_password',
            detail: "That is not this account's current password.",
          },
          { status: 403 },
        ),
    ),
  );

// The screen as it loads again after the change, with the account no longer flagged.
const reload = (breakGlass: TBreakGlass, admin = ADMIN) => {
  server.use(me(false), setupStatus(breakGlass, admin));
  render(<ChangePasswordScene />, { wrapper });
};

const refuseStorage = () => {
  const refuse = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
};

const REUSED = 'New password may not match any of the last 5 passwords';

const refuseAsReused = () =>
  server.use(
    http.post(
      API_CONFIG_MOCKS.accounts.resetCurrentUserPassword.mockedUrl,
      () =>
        HttpResponse.json(
          {
            title: 'Error',
            code: 'password_reused',
            detail: REUSED,
            errors: [],
          },
          { status: 400 },
        ),
    ),
  );

const answerWithReview = (pending: { pr_url?: string; command?: string }) =>
  server.use(
    API_CONFIG_MOCKS.accounts.resetCurrentUserPassword.post.success({
      mockedResponse: {
        message: 'password reset',
        git: {
          enabled: true,
          auto_merge: false,
          committed: true,
          merged: false,
          pending,
        },
      },
    }),
  );

const expectNoForm = () => {
  expect(screen.queryByLabelText('New Password')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('heading', { name: 'Set your own password' }),
  ).not.toBeInTheDocument();
};

describe('ChangePasswordScene', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.getState().reset();
    window.localStorage.clear();
  });

  test('says why the change is due and offers a way out', async () => {
    render(<ChangePasswordScene />, { wrapper });

    expect(
      await screen.findByRole('heading', { name: 'Set your own password' }),
    ).toBeInTheDocument();
    // The rule is stated before the operator can break it.
    expect(screen.getByText(/at least 12 characters/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Log out/ })).toBeInTheDocument();
  });

  test('logs out to the plain login, so a later sign-in is not sent back here', async () => {
    render(<ChangePasswordScene />, { wrapper });

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: /Log out/ }));

    expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/login' });
  });

  test('changes the password with the issued one as current, then signs out to sign in again', async () => {
    const sent: { body?: unknown } = {};
    recordChange(sent);

    await submit();

    await waitFor(() => expect(signOut).toHaveBeenCalledWith(SIGN_IN_AGAIN));
    expect(sent.body).toEqual({
      current_password: ISSUED_PASSWORD,
      new_password: NEW_PASSWORD,
    });
    // The change ended this session, so nothing tries to enter the console on it.
    expect(replace).not.toHaveBeenCalled();
    expect(readPendingReview(ADMIN)).toBeNull();
  });

  test('a wrong current password is marked on that field, and nothing signs out', async () => {
    refuseCurrentPassword();

    await submit();

    expect(
      await screen.findByText('That is not your current password.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("That is not this account's current password."),
    ).not.toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  test('holds on the pending review before signing in again', async () => {
    answerWithReview({ pr_url: PR_URL });

    await submit();

    expect(
      await screen.findByText('Merge the review to keep this password'),
    ).toBeInTheDocument();
    // The change is made by now, so the screen no longer asks for one.
    expect(
      screen.getByRole('heading', { name: 'Password set' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Choose your own/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review' }),
    ).toHaveAttribute('href', PR_URL);
    expect(replace).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Continue' }));
    expect(signOut).toHaveBeenCalledWith(SIGN_IN_AGAIN);
    expect(replace).not.toHaveBeenCalled();
  });

  test('keeps the merge command for a reload, and never the password', async () => {
    answerWithReview({ command: COMMAND });

    await submit();

    expect(await screen.findByText(commandBlock)).toBeInTheDocument();
    const stored = window.localStorage.getItem('dfe_pending_review:admin');
    expect(stored).not.toContain(NEW_PASSWORD);
    expect(readPendingReview(ADMIN)).toEqual({
      pr_url: null,
      command: COMMAND,
      branch: null,
    });
  });

  test.each([
    {
      case: 'its command over an older stored one',
      held: { branch: BRANCH, command: COMMAND },
      stored: { branch: OLDER, command: 'git merge older', pr_url: PR_URL },
      links: 0,
      command: true,
      branch: false,
    },
    {
      case: 'its command in a browser that stored nothing',
      held: { branch: BRANCH, command: COMMAND },
      stored: null,
      links: 0,
      command: true,
      branch: false,
    },
    {
      case: 'the branch alone where it gives no command',
      held: { branch: BRANCH },
      stored: null,
      links: 0,
      command: false,
      branch: true,
    },
    {
      case: 'the stored link for the branch it names',
      held: { branch: BRANCH },
      stored: { branch: BRANCH, pr_url: PR_URL },
      links: 1,
      command: false,
      branch: false,
    },
    {
      case: 'no stored link for another branch',
      held: { branch: BRANCH },
      stored: { branch: OLDER, pr_url: PR_URL },
      links: 0,
      command: false,
      branch: true,
    },
    {
      case: 'no stored link where neither names a branch',
      held: { branch: null, command: COMMAND },
      stored: { pr_url: PR_URL },
      links: 0,
      command: true,
      branch: false,
    },
    {
      case: 'the stored link as a saved one where it names no instruction',
      held: null,
      stored: { command: COMMAND, pr_url: PR_URL },
      links: 0,
      saved: 1,
      command: false,
      branch: false,
    },
    {
      case: 'nothing stored where its instruction is empty',
      held: { branch: null, command: '', pr_url: null },
      stored: { command: COMMAND },
      links: 0,
      command: false,
      branch: false,
    },
  ])(
    'a reload while unmerged shows $case',
    async ({ held, stored, links, saved = 0, command, branch }) => {
      if (stored) {
        savePendingReview(ADMIN, stored);
      }

      reload(heldOn(held));

      const instructed = links > 0 || command || branch;
      expect(
        await screen.findByText(
          instructed
            ? 'Merge the review to keep this password'
            : 'A merge is still needed to keep this password',
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Password set' }),
      ).toBeInTheDocument();
      expect(
        screen.queryAllByRole('link', { name: 'Open the review' }),
      ).toHaveLength(links);
      expect(
        screen.queryAllByRole('link', {
          name: 'Open the last review this browser saved',
        }),
      ).toHaveLength(saved);
      expect(screen.queryAllByText(commandBlock)).toHaveLength(command ? 1 : 0);
      // The command names the branch too, so the sentence is what is looked for.
      expect(
        screen.queryByText(/The review is on the branch/)?.textContent,
      ).toBe(
        branch
          ? `The review is on the branch ${BRANCH}. Merge it in your forge, or ask whoever runs the deploy repo to.`
          : undefined,
      );
      expect(
        screen.queryAllByText(/^Run this in a clone of the deploy repo/),
      ).toHaveLength(command ? 1 : 0);
      expect(screen.queryByText(/not confirmed/)).not.toBeInTheDocument();
      expectNoForm();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  test.each([
    { case: 'the review merged', breakGlass: SETTLED },
    {
      case: 'the account is not reviewed',
      breakGlass: { ...UNMERGED, enabled: false },
    },
    {
      case: 'nothing was committed',
      breakGlass: { ...UNMERGED, committed: false },
    },
    {
      case: "the review is another account's",
      breakGlass: UNMERGED,
      admin: 'someone-else',
    },
  ])(
    'a browser with nothing stored enters the console where $case',
    async ({ breakGlass, admin }) => {
      reload(breakGlass, admin);

      await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
      expectNoForm();
    },
  );

  test.each([
    {
      from: 'the instruction the deployment holds',
      held: { branch: BRANCH, pr_url: 'javascript:alert(1)' },
      stored: null,
    },
    {
      from: 'what this browser kept',
      held: null,
      stored: { pr_url: 'reviews/123' },
    },
  ])('links only a web address from $from', async ({ held, stored }) => {
    if (stored) savePendingReview(ADMIN, stored);
    server.use(me(false), setupStatus(heldOn(held)));

    render(<ChangePasswordScene />, { wrapper });

    expect(
      await screen.findByRole('heading', { name: 'Password set' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    if (held) {
      expect(screen.getByText(held.pr_url)).toBeInTheDocument();
      expect(screen.getByText(held.branch)).toBeInTheDocument();
    }
  });

  test('once the review merges, the stored instruction is cleared and the console opens', async () => {
    savePendingReview(ADMIN, { command: COMMAND });

    reload(SETTLED);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(readPendingReview(ADMIN)).toBeNull();
    expectNoForm();
  });

  test('a storage that throws still gives the waiting state on a reload', async () => {
    refuseStorage();

    reload(UNMERGED);

    expect(
      await screen.findByText('A merge is still needed to keep this password'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Log out/ })).toBeInTheDocument();
    expectNoForm();
  });

  test('a storage that throws still shows the command the change was given', async () => {
    refuseStorage();
    answerWithReview({ command: COMMAND });

    await submit();

    expect(await screen.findByText(commandBlock)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  test('an account still on an issued password gets the form, whatever is stored', async () => {
    savePendingReview(ADMIN, { command: COMMAND });
    server.use(me(true), setupStatus(UNMERGED));

    render(<ChangePasswordScene />, { wrapper });

    expect(
      await screen.findByRole('heading', { name: 'Set your own password' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(commandBlock)).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  const unreadableStatus = () =>
    http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, () =>
      HttpResponse.json({ message: 'unavailable' }, { status: 503 }),
    );

  test.each([
    { case: 'command', stored: { command: COMMAND }, shown: commandBlock },
    { case: 'branch', stored: { branch: BRANCH }, shown: BRANCH },
  ])(
    'an unreadable setup-status shows the stored $case as unconfirmed',
    async ({ stored, shown }) => {
      savePendingReview(ADMIN, stored);
      server.use(me(false), unreadableStatus());

      render(<ChangePasswordScene />, { wrapper });

      expect(
        await screen.findByText(
          /From this browser, not confirmed/,
          {},
          { timeout: 5000 },
        ),
      ).toBeInTheDocument();
      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(
        screen.getByText('A merge may still be needed to keep this password'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/works now/)).not.toBeInTheDocument();
      expect(readPendingReview(ADMIN)).not.toBeNull();
      expectNoForm();
      expect(replace).not.toHaveBeenCalled();

      server.use(setupStatus(heldOn({ branch: OLDER })));
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText(OLDER)).toBeInTheDocument();
      expect(screen.queryByText(/not confirmed/)).not.toBeInTheDocument();
    },
  );

  test.each([
    {
      case: 'the review it has now',
      answer: setupStatus(heldOn({ branch: BRANCH })),
      shown: BRANCH,
    },
    {
      case: 'that it could not ask',
      answer: unreadableStatus(),
      shown: "Couldn't check whether a merge is needed",
    },
  ])(
    'an answer from before this screen opened gives way to $case',
    async ({ answer, shown }) => {
      server.use(me(false), setupStatus(SETTLED));
      const { rerender } = render(<ChangePasswordScene key="first" />, {
        wrapper,
      });
      await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
      replace.mockClear();

      server.use(answer);
      rerender(<ChangePasswordScene key="second" />);

      expect(
        await screen.findByText(shown, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  test('a retry that fails again says so and keeps the focus', async () => {
    server.use(me(false), unreadableStatus());
    render(<ChangePasswordScene />, { wrapper });
    const retry = await screen.findByRole(
      'button',
      { name: 'Try again' },
      { timeout: 5000 },
    );

    await userEvent.setup().click(retry);

    expect(
      await screen.findByText(/Still couldn't check/, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(retry).toHaveFocus();
  });

  test('a later failed read keeps the instruction, under its error and a retry', async () => {
    server.use(me(false), setupStatus(heldOn({ branch: BRANCH })));
    render(<ChangePasswordScene />, { wrapper });
    await screen.findByText(BRANCH);

    server.use(unreadableStatus());
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(
      await screen.findByRole(
        'button',
        { name: 'Try again' },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(BRANCH)).toBeInTheDocument();
    focusManager.setFocused(undefined);
  });

  test('the form is locked while the change is being made', async () => {
    server.use(
      http.post(
        API_CONFIG_MOCKS.accounts.resetCurrentUserPassword.mockedUrl,
        () => new Promise<never>(() => undefined),
      ),
    );

    await submit();

    await waitFor(() =>
      expect(screen.getByLabelText('New Password')).toBeDisabled(),
    );
    expect(screen.getByRole('button', { name: /Log out/ })).toBeEnabled();
  });

  test('an unreadable account is offered neither the form nor the console', async () => {
    const meUrl = API_CONFIG_MOCKS.auth.me.mockedUrl;
    server.use(
      http.get(meUrl, () =>
        HttpResponse.json({ message: 'unavailable' }, { status: 503 }),
      ),
    );
    render(<ChangePasswordScene />, { wrapper });
    const retry = await screen.findByRole(
      'button',
      { name: 'Try again' },
      { timeout: 5000 },
    );
    expect(screen.getByText("Couldn't load your account")).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Continue' }),
    ).not.toBeInTheDocument();
    expectNoForm();

    let answer = () => {};
    const asked = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(me(false), setupStatus(heldOn({ branch: BRANCH })));
    // Falls through to the answer above once let go.
    server.use(http.get(meUrl, () => asked.then(() => undefined)));
    await userEvent.setup().click(retry);
    expect(retry).toHaveFocus();
    answer();

    expect(await screen.findByText(BRANCH)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Password set' }),
      ).toHaveFocus(),
    );
  });

  test('an unreadable setup-status with nothing stored asks again, and never shows the form', async () => {
    server.use(me(false), unreadableStatus());
    render(<ChangePasswordScene />, { wrapper });
    const retry = await screen.findByRole(
      'button',
      { name: 'Try again' },
      { timeout: 5000 },
    );
    expectNoForm();

    server.use(setupStatus(heldOn({ branch: BRANCH, command: COMMAND })));
    await userEvent.setup().click(retry);

    expect(await screen.findByText(commandBlock)).toBeInTheDocument();
  });

  test('shows the engine refusal and stays put', async () => {
    refuseAsReused();

    await submit();

    expect(await screen.findByText(REUSED)).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  test.each(['Current Password', 'New Password', 'Confirm Password'])(
    'clears the engine refusal once %s is edited',
    async (field) => {
      refuseAsReused();

      await submit();
      expect(await screen.findByText(REUSED)).toBeInTheDocument();

      await userEvent.setup().type(screen.getByLabelText(field), 'x');

      await waitFor(() =>
        expect(screen.queryByText(REUSED)).not.toBeInTheDocument(),
      );
    },
  );

  test('refuses mismatched passwords before calling the engine', async () => {
    await submit(NEW_PASSWORD, `${NEW_PASSWORD}-typo`);

    expect(
      await screen.findByText('Passwords do not match'),
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  test('the wrong-password mark clears once the current password is edited', async () => {
    refuseCurrentPassword();

    await submit();
    expect(
      await screen.findByText('That is not your current password.'),
    ).toBeInTheDocument();

    await userEvent
      .setup()
      .type(screen.getByLabelText('Current Password'), 'x');

    await waitFor(() =>
      expect(
        screen.queryByText('That is not your current password.'),
      ).not.toBeInTheDocument(),
    );
  });
});

describe('dark mode', () => {
  test('the card, its copy and the logo carry a dark pair, so the form stays readable', async () => {
    render(<ChangePasswordScene />, { wrapper });

    const intro = await screen.findByText(/You signed in with the password/);
    const card = intro.closest('main')?.firstElementChild;
    expect(card).toHaveClass(
      'bg-background',
      'dark:bg-dark-background',
      'text-foreground',
      'dark:text-dark-foreground',
    );
    expect(intro).toHaveClass('dark:text-dark-foreground-muted');
    expect(card?.querySelector('svg')).toHaveClass('dark:text-white');
  });
});
