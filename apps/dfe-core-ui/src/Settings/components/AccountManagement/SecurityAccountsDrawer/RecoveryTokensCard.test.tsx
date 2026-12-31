import { Drawer } from '@/core/components/Drawer';
import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { createQueryClient } from '@/core/config/api/queryClient';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { confirmReauth } from '@/core/utils/test-utils/confirmReauth';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useEffect, useState } from 'react';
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

/** The button once the caller is known to be an admin. */
const issueButton = async () => {
  // Asked for again each time, because the card draws another once it knows.
  const button = () => screen.getByRole('button', { name: 'Issue new set' });
  await waitFor(() => expect(button()).toBeEnabled(), BACKSTOP);
  return button();
};

const issue = async () => {
  const user = userEvent.setup();
  await user.click(await issueButton());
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

/** Stands in for the router: the card shows on its own address only. */
const Routed = () => {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const follow = () => setPath(window.location.pathname);
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);
  return path === '/settings' ? <RecoveryTokensCard /> : <p>Elsewhere</p>;
};

const goBack = async () => {
  const popped = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  );
  window.history.back();
  await popped;
};

describe('RecoveryTokensCard', () => {
  test('says when the set was issued, by whom and how many are left', async () => {
    render(<RecoveryTokensCard />, { wrapper });

    expect(await screen.findByText('alice', {}, BACKSTOP)).toBeInTheDocument();
    expect(screen.getByText('20 Dec 2026, 03:04 UTC')).toBeInTheDocument();
    expect(screen.getByText('7 of 10')).toBeInTheDocument();
    expect(screen.getByText(/stops the old one working/)).toBeInTheDocument();
  });

  test('a status read that fails once is asked again', async () => {
    server.use(
      http.get(
        TOKENS.mockedUrl,
        () => new HttpResponse(null, { status: 503 }),
        {
          once: true,
        },
      ),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <App>
          <RecoveryTokensCard />
        </App>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('alice', {}, BACKSTOP)).toBeInTheDocument();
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

  test('after a download alone, Done asks whether the file is saved', async () => {
    render(<RecoveryTokensCard />, { wrapper });
    const user = await issue();
    await downloaded(user);
    expect(leavingAsks()).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findAllByText('Is the file saved?')).not.toHaveLength(
      0,
    );
    await user.click(screen.getByRole('button', { name: 'Yes, close' }));

    await waitFor(() => expect(tokensShown()).toBeNull());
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

  test.each([
    [7, /old set keeps working/],
    [0, /These tokens do not work until a reviewer accepts them/],
  ])(
    'with %i tokens unused, a set waiting for review is named to anyone who looks',
    async (remaining, detail) => {
      server.use(
        TOKENS.get.success({
          issued: 10,
          remaining,
          pending: { pr_url: 'https://git.example/pr/1', branch: 'b' },
        }),
      );

      render(<RecoveryTokensCard />, { wrapper });

      expect(await screen.findByText(detail, {}, BACKSTOP)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', 'https://git.example/pr/1');
      expect(
        screen.getByRole('button', { name: 'Issue new set' }),
      ).not.toHaveClass('ant-btn-primary');
    },
  );

  test('offers no issue to an account writer who is not an admin', async () => {
    server.use(
      API_CONFIG_MOCKS.auth.me.get.success({
        mockedResponse: {
          ...ADMIN_MOCKED_RESPONSE,
          permissions: ['account:read', 'account:write'],
        },
      }),
    );

    render(<RecoveryTokensCard />, { wrapper });

    expect(
      await screen.findByRole('button', { name: 'Issue new set' }, BACKSTOP),
    ).toBeDisabled();
  });

  test('an issue whose answer is lost reads the set again, and a failed read holds the button', async () => {
    let sent = false;
    server.use(
      http.get(TOKENS.mockedUrl, () =>
        sent
          ? HttpResponse.json(
              { title: 'Error', detail: 'Deploy repo not answering' },
              { status: 503 },
            )
          : HttpResponse.json({
              issued: 10,
              remaining: 7,
              issued_by: 'alice',
            }),
      ),
      http.post(TOKENS.mockedUrl, () => {
        sent = true;
        return HttpResponse.error();
      }),
    );
    render(<RecoveryTokensCard />, { wrapper });
    const user = userEvent.setup();
    await user.click(await issueButton());

    await confirmReauth(user);

    expect(
      await screen.findByText('Deploy repo not answering', {}, BACKSTOP),
    ).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Issue new set/ }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  });

  test('a password check cancelled before its answer issues nothing', async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let checked = 0;
    server.use(
      http.post(API_CONFIG_MOCKS.auth.reauth.mockedUrl, async () => {
        await answered;
        checked += 1;
        return HttpResponse.json({ grant: 'late', expires_in: 600 });
      }),
    );
    render(<RecoveryTokensCard />, { wrapper });
    const user = userEvent.setup();
    await user.click(await issueButton());
    await confirmReauth(user);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    answer();
    await waitFor(() => expect(checked).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(grants).toEqual([]);
  });

  test.each([
    ['a set', undefined],
    ['a failure', HttpResponse.error()],
  ])(
    'Back and reload are held while the answer is awaited, then %s arrives',
    async (_, failure) => {
      window.history.pushState(null, '', '/other');
      window.history.pushState(null, '', '/settings');
      let answer = () => {};
      const answered = new Promise<void>((resolve) => {
        answer = resolve;
      });
      server.use(
        http.post(TOKENS.mockedUrl, async () => {
          await answered;
          // Nothing returned leaves the request to the handler that issues.
          return failure;
        }),
      );
      render(<Routed />, { wrapper });
      const user = userEvent.setup();
      await user.click(await issueButton());
      await confirmReauth(user);
      await waitFor(() => expect(grants).toHaveLength(1));

      expect(leavingAsks()).toBe(true);
      await goBack();
      expect(window.location.pathname).toBe('/settings');

      answer();
      if (!failure) {
        expect(
          await screen.findByText(/dfe_rt_fake_one/, {}, BACKSTOP),
        ).toBeInTheDocument();
        return;
      }
      await waitFor(() => expect(leavingAsks()).toBe(false));
      // One step is enough again, so no spare entry was left behind.
      await new Promise((resolve) => setTimeout(resolve, 50));
      await goBack();
      expect(await screen.findByText('Elsewhere')).toBeInTheDocument();
    },
  );

  test('copying the review command after the tokens makes Done ask again', async () => {
    server.use(
      TOKENS.post.success({
        ...HELD,
        git: { ...HELD.git, pending: { command: 'accept b', branch: 'b' } },
      }),
    );
    render(<RecoveryTokensCard />, { wrapper });
    const user = await issue();
    const [command, tokens] = screen.getAllByRole('button', {
      name: 'Copy to clipboard',
    });
    await user.click(tokens);
    await screen.findByText('Copied to the clipboard.');

    await user.click(command);
    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(
      await screen.findByRole('button', { name: 'Keep them open' }),
    ).toBeInTheDocument();
  });

  test('says what re-entering the password does in plain words', async () => {
    const user = userEvent.setup();
    render(<RecoveryTokensCard />, { wrapper });

    await user.click(await issueButton());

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
