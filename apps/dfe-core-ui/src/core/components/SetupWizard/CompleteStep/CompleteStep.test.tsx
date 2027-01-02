import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { TFetchSetupStatusResponse } from '@/core/hooks/useFetchSetupStatus/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { confirmReauth } from '@/core/utils/test-utils/confirmReauth';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { CompleteStep } from '.';
import { server } from './CompleteStep.mocks';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const status = (
  overrides: Partial<TFetchSetupStatusResponse>,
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
  deploy_kind: 'docker',
  credential_fetch_command: 'make creds',
  default_engine: 'MergeTree',
  default_ttl_days: 90,
  admin_username: 'admin',
  admin_retired: false,
  retire_admin_available: false,
  ...overrides,
});

const BACKSTOP = { timeout: 15_000 };

describe('CompleteStep', () => {
  test('keeps the admin: never offers to retire it, even when the engine would accept it', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({ retire_admin_available: true }),
      }),
    );

    render(<CompleteStep goPrevious={vi.fn()} />, { wrapper });

    expect(
      await screen.findByText(/stays as your local way in/, {}, BACKSTOP),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retire/ })).toBeNull();
    expect(screen.queryByText(/retired/i)).toBeNull();
  });

  test('names the deployment own admin account and where to reset it', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({ admin_username: 'installer' }),
      }),
    );

    render(<CompleteStep goPrevious={vi.fn()} />, { wrapper });

    expect(
      await screen.findByText('installer', {}, BACKSTOP),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Account Management, Security accounts/),
    ).toBeInTheDocument();
  });

  test('reports an admin an operator has already retired', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({ admin_retired: true }),
      }),
    );

    render(<CompleteStep goPrevious={vi.fn()} />, { wrapper });

    await waitFor(() => {
      expect(
        screen.getByText('The admin account is retired'),
      ).toBeInTheDocument();
    }, BACKSTOP);
    expect(screen.queryByText(/stays as your local way in/)).toBeNull();
  });

  test.each([
    [
      'offers the first set, and says it can be skipped',
      0,
      'Issue recovery tokens',
    ],
    ['offers to replace a set already issued', 10, 'Issue a new set'],
  ])('%s', async (_case, issued, button) => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
      API_CONFIG_MOCKS.recovery.tokens.get.success({ issued }),
    );

    render(<CompleteStep />, { wrapper });

    expect(
      await screen.findByRole('button', { name: button }, BACKSTOP),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Get started/ })).toBeEnabled();
  });

  test('steps the offer down while an issued set waits for review', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
      API_CONFIG_MOCKS.recovery.tokens.get.success({
        issued: 0,
        pending: { pr_url: 'https://git.example/pr/1', branch: 'b' },
      }),
    );

    render(<CompleteStep />, { wrapper });

    const offer = await screen.findByRole(
      'button',
      { name: 'Issue recovery tokens' },
      BACKSTOP,
    );
    expect(
      screen.getByText('The new recovery tokens are waiting for review'),
    ).toBeInTheDocument();
    expect(offer).not.toHaveClass('ant-btn-primary');
  });

  test('offers no issue to a caller who is not an admin', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
      API_CONFIG_MOCKS.auth.me.get.success(),
      API_CONFIG_MOCKS.recovery.tokens.get.success({ issued: 0 }),
    );

    render(<CompleteStep />, { wrapper });

    expect(
      await screen.findByText(
        'Only an admin can issue recovery tokens.',
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Issue recovery tokens' }),
    ).toBeDisabled();
  });

  test('holds Back and Get started while a set is being issued', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
      API_CONFIG_MOCKS.auth.me.get.success({
        mockedResponse: ADMIN_MOCKED_RESPONSE,
      }),
      API_CONFIG_MOCKS.auth.reauth.post.success(),
      API_CONFIG_MOCKS.recovery.tokens.get.success({ issued: 0 }),
      http.post(API_CONFIG_MOCKS.recovery.tokens.mockedUrl, () =>
        delay('infinite'),
      ),
    );
    const user = userEvent.setup();
    render(<CompleteStep goPrevious={vi.fn()} />, { wrapper });
    const issue = await screen.findByRole(
      'button',
      { name: 'Issue recovery tokens' },
      BACKSTOP,
    );
    await waitFor(() => expect(issue).toBeEnabled());
    await user.click(issue);

    await confirmReauth(user);

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Get started/ }),
      ).toBeDisabled(),
    );
    expect(screen.getByRole('button', { name: /Back/ })).toBeDisabled();
  });

  test('offers no tokens where the deployment cannot keep them', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
      API_CONFIG_MOCKS.recovery.tokens.get.error(),
    );

    render(<CompleteStep />, { wrapper });

    await screen.findByText(/stays as your local way in/, {}, BACKSTOP);
    expect(screen.queryByText('Recovery tokens')).toBeNull();
  });

  test('shows why the token status is unread, with a way to read it again', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
      API_CONFIG_MOCKS.recovery.tokens.get.error(503, 'repo_busy'),
    );

    render(<CompleteStep />, { wrapper });

    expect(
      await screen.findByText(
        "Couldn't check for recovery tokens.",
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  });

  test('offers Back while there is a step to go back to', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
    );
    const goPrevious = vi.fn();

    render(<CompleteStep goPrevious={goPrevious} />, { wrapper });
    await userEvent.click(
      await screen.findByRole('button', { name: /Back/ }, BACKSTOP),
    );

    expect(goPrevious).toHaveBeenCalledTimes(1);
  });

  test('offers no Back once the steps behind it are closed', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.setupStatus.get.success({
        mockedResponse: status({}),
      }),
    );

    render(<CompleteStep />, { wrapper });

    expect(
      await screen.findByRole('button', { name: /Get started/ }, BACKSTOP),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Back/ }),
    ).not.toBeInTheDocument();
  });
});
