import { Drawer } from '@/core/components/Drawer';
import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { confirmReauth } from '@/core/utils/test-utils/confirmReauth';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { App } from 'antd';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { RecoveryTokensCard } from './RecoveryTokensCard';

const TOKENS = API_CONFIG_MOCKS.recovery.tokens;
const BACKSTOP = { timeout: 15_000 };

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.auth.reauth.post.success(),
  TOKENS.get.success({
    issued_at: '2026-12-20T03:04:00+00:00',
    issued_by: 'alice',
    issued: 10,
    remaining: 7,
  }),
  TOKENS.post.success(),
);
// The reauth grant each issue carried.
const grants: (string | null)[] = [];
server.events.on('request:start', ({ request }) => {
  if (request.method === 'POST' && request.url.endsWith(TOKENS.mockedUrl)) {
    grants.push(request.headers.get('X-DFE-Reauth'));
  }
});

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
  window.sessionStorage.clear();
  grants.length = 0;
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper()
  .withReactQuery()
  .withTheme()
  .withWrapper(({ children }) => <App>{children}</App>);

const issue = async () => {
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Issue new set' }, BACKSTOP),
  );
  await confirmReauth(user);
  await screen.findByText(/dfe_rt_fake_one/, {}, BACKSTOP);
  return user;
};

const tokensShown = () => screen.queryByText(/dfe_rt_fake_one/);

/** A set the deploy repo holds for review. */
const HELD = {
  live: false,
  git: {
    enabled: true,
    auto_merge: false,
    committed: true,
    merged: false,
    pending: { pr_url: 'https://git.example/pr/1', branch: 'b' },
  },
};

const WARNING = 'Closing now may discard unsaved data.';

/** The text of the file the Download button saves. */
const downloaded = async (user: UserEvent) => {
  const saved: Blob[] = [];
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    saved.push(blob as Blob);
    return 'blob:tokens';
  });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined);
  await user.click(screen.getByRole('button', { name: 'Download' }));
  create.mockRestore();
  click.mockRestore();
  return saved[0].text();
};

/** Whether the browser would ask before leaving the page. */
const leavingAsks = () =>
  !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

describe('RecoveryTokensCard', () => {
  test('says when the set was issued, by whom and how many are left', async () => {
    render(<RecoveryTokensCard />, { wrapper });

    expect(await screen.findByText('alice', {}, BACKSTOP)).toBeInTheDocument();
    expect(screen.getByText('20 Dec 2026, 03:04 UTC')).toBeInTheDocument();
    expect(screen.getByText('7 of 10')).toBeInTheDocument();
    expect(screen.getByText(/stops the old one working/)).toBeInTheDocument();
  });

  test('issues behind the re-auth grant and asks before an unsaved set is closed', async () => {
    render(<RecoveryTokensCard />, { wrapper });

    const user = await issue();

    expect(grants).toEqual(['reauth-grant']);
    expect(
      screen.getByText('The old set no longer works.'),
    ).toBeInTheDocument();
    expect(leavingAsks()).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(
      await screen.findByRole('button', { name: 'Keep them open' }),
    );
    expect(tokensShown()).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copy to clipboard' }));
    expect(
      await screen.findByText('Copied to the clipboard.'),
    ).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(
      'dfe_rt_fake_one\ndfe_rt_fake_two',
    );
    expect(leavingAsks()).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(tokensShown()).toBeNull());
    const kept = JSON.stringify([
      { ...window.localStorage },
      { ...window.sessionStorage },
      window.location.href,
    ]);
    expect(kept).not.toContain('dfe_rt_');
  });

  test('says a held set waits for review and that the old one still works', async () => {
    server.use(
      TOKENS.post.success({
        live: false,
        git: {
          enabled: true,
          auto_merge: false,
          committed: true,
          merged: false,
          pending: { pr_url: 'https://git.example/pr/1', branch: 'b' },
        },
      }),
    );
    render(<RecoveryTokensCard />, { wrapper });

    await issue();

    expect(
      screen.getByText('The new recovery tokens are waiting for review'),
    ).toBeInTheDocument();
    expect(screen.getByText(/old set keeps working/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open the review request' }),
    ).toHaveAttribute('href', 'https://git.example/pr/1');
    expect(screen.queryByText('The old set no longer works.')).toBeNull();
  });

  test.each([
    [0, 'Issue recovery tokens', 'tabler-key'],
    [10, 'Issue new set', 'tabler-refresh'],
  ])(
    'with %i issued the button sits beside the title, with its own icon',
    async (issued, name, icon) => {
      server.use(TOKENS.get.success({ issued }));

      render(<RecoveryTokensCard />, { wrapper });

      const button = await screen.findByRole('button', { name }, BACKSTOP);
      // On the title row, beside the text column, as the account cards have it.
      expect(button.previousElementSibling).toHaveClass('flex-col');
      expect(button.previousElementSibling).toHaveTextContent(
        'Recovery tokens',
      );
      expect(button.querySelector('svg')?.getAttribute('class')).toContain(
        icon,
      );
    },
  );

  test('without a deploy repo it says why, and offers nothing', async () => {
    server.use(TOKENS.get.error());

    render(<RecoveryTokensCard />, { wrapper });

    expect(
      await screen.findByText(/Enable gitops/, {}, BACKSTOP),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('a second Enter on the close question keeps the unsaved set', async () => {
    render(<RecoveryTokensCard />, { wrapper });
    const user = await issue();

    screen.getByRole('button', { name: 'Done' }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Keep them open' }),
      ).toHaveFocus(),
    );
    await user.keyboard('{Enter}');

    expect(tokensShown()).toBeInTheDocument();
  });

  test('asks before Back drops an unsaved set', async () => {
    render(<RecoveryTokensCard />, { wrapper });
    await issue();

    window.dispatchEvent(new PopStateEvent('popstate'));

    expect(
      await screen.findByRole('button', { name: 'Keep them open' }),
    ).toBeInTheDocument();
    expect(tokensShown()).toBeInTheDocument();
  });

  test.each([
    ['a live set', {}, false],
    ['a held set', HELD, true],
  ])('the saved file of %s says how to use it', async (_, posted, held) => {
    server.use(TOKENS.post.success(posted));
    render(<RecoveryTokensCard />, { wrapper });
    const user = await issue();

    const text = await downloaded(user);

    expect(text).toContain('/login and choose "Use a recovery token"');
    expect(text.includes('NOT USABLE YET')).toBe(held);
    // The whole line, so only the review request's own address passes.
    expect(text.match(/^Review request: (.*)$/m)?.[1]).toBe(
      held ? 'https://git.example/pr/1' : undefined,
    );
    expect(text).toContain('dfe_rt_fake_two');
  });

  test('still says a set waits for review on a later visit, without its tokens', async () => {
    server.use(TOKENS.post.success(HELD));
    const first = render(<RecoveryTokensCard />, { wrapper });
    await issue();
    first.unmount();

    render(<RecoveryTokensCard />, { wrapper });

    expect(
      await screen.findByText(
        'The new recovery tokens are waiting for review',
        {},
        BACKSTOP,
      ),
    ).toBeInTheDocument();
    expect(window.sessionStorage.getItem('dfe-recovery-held')).not.toContain(
      'dfe_rt_',
    );
  });

  test('says what re-entering the password does in plain words', async () => {
    const user = userEvent.setup();
    render(<RecoveryTokensCard />, { wrapper });

    await user.click(
      await screen.findByRole('button', { name: 'Issue new set' }, BACKSTOP),
    );

    expect(
      await screen.findByText(
        (_, element) =>
          element?.tagName === 'P' &&
          element.textContent ===
            'You are about to replace the recovery tokens.',
      ),
    ).toBeInTheDocument();
  });

  test('a drawer closes without a warning once the set is saved, and focus returns', async () => {
    const onClose = vi.fn();
    render(
      <Drawer title="Security accounts" open onClose={onClose}>
        <RecoveryTokensCard />
      </Drawer>,
      { wrapper },
    );
    const user = await issue();
    await user.click(screen.getByRole('button', { name: 'Copy to clipboard' }));
    await screen.findByText('Copied to the clipboard.');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(tokensShown()).toBeNull());

    // A click outside is what warns where the drawer counts itself changed.
    fireEvent.click(document.querySelector('.ant-drawer-mask') as Element);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Issue new set' }),
      ).toHaveFocus(),
    );
  });
});
