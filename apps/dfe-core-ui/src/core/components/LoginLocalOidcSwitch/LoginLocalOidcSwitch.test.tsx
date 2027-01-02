import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { LoginScene } from '@/core/scenes/LoginScene';
import { navigateWithReload } from '@/core/utils/navigation';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { signIn } from 'next-auth/react';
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
import { LoginLocalOidcSwitch } from '.';
import { REMEMBER_LABEL, type TLoginChoice } from './loginChoice';

vi.mock('@/core/utils/navigation', () => ({ navigateWithReload: vi.fn() }));

const CHOICE_KEY = 'dfe_login_choice';

const PROVIDERS = [{ name: 'corp-sso', display_name: 'Corporate SSO' }];

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

const remember = (choice: TLoginChoice) =>
  window.localStorage.setItem(CHOICE_KEY, JSON.stringify(choice));

const rememberedChoice = () =>
  JSON.parse(window.localStorage.getItem(CHOICE_KEY) ?? 'null');

const renderSwitch = (oidcProviders = PROVIDERS) => {
  server.use(
    http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, () =>
      HttpResponse.json({ oidc_providers: oidcProviders }),
    ),
  );
  render(<LoginLocalOidcSwitch callbackUrl="/" />, { wrapper });
};

const localPanel = async () => {
  await userEvent.click(
    await screen.findByRole('tab', { name: 'Login with Local' }),
  );
  return within(screen.getByRole('tabpanel', { name: 'Login with Local' }));
};

const loginLocally = async (panel: ReturnType<typeof within>) => {
  const user = userEvent.setup();
  await user.type(panel.getByLabelText('Username or Email'), 'kaz');
  await user.type(panel.getByLabelText('Password'), 'kaz-password');
  await user.click(panel.getByRole('button', { name: 'Login' }));
};

describe('LoginLocalOidcSwitch', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test.each<{ when: string; stored: TLoginChoice | null; opens: string }>([
    { when: 'nothing is remembered', stored: null, opens: 'Login with OIDC' },
    {
      when: 'a provider is remembered',
      stored: { method: 'oidc', provider: 'corp-sso' },
      opens: 'Login with OIDC',
    },
    {
      when: 'local is remembered',
      stored: { method: 'local' },
      opens: 'Login with Local',
    },
  ])('opens on $opens when $when', async ({ stored, opens }) => {
    if (stored !== null) {
      remember(stored);
    }

    renderSwitch();

    expect(
      await screen.findByRole('tab', { name: opens, selected: true }),
    ).toBeInTheDocument();
  });

  test('ticks the local box when local is remembered', async () => {
    remember({ method: 'local' });
    renderSwitch();

    const panel = await localPanel();

    expect(
      panel.getByRole('checkbox', { name: REMEMBER_LABEL, checked: true }),
    ).toBeInTheDocument();
  });

  test('remembers local when it logs in ticked', async () => {
    renderSwitch();
    const panel = await localPanel();

    await userEvent.click(
      panel.getByRole('checkbox', { name: REMEMBER_LABEL }),
    );
    await loginLocally(panel);

    expect(rememberedChoice()).toEqual({ method: 'local' });
  });

  test('forgets a remembered provider when it logs in locally unticked', async () => {
    remember({ method: 'oidc', provider: 'corp-sso' });
    renderSwitch();
    const panel = await localPanel();

    await loginLocally(panel);

    expect(rememberedChoice()).toBeNull();
  });

  test('offers no remembering when local is the only way in', async () => {
    renderSwitch([]);

    expect(
      await screen.findByLabelText('Username or Email'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: REMEMBER_LABEL }),
    ).not.toBeInTheDocument();
  });

  test('says when the sign-in options could not be read', async () => {
    server.use(
      http.get(
        API_CONFIG_MOCKS.auth.setupStatus.mockedUrl,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    render(<LoginLocalOidcSwitch callbackUrl="/" />, { wrapper });

    expect(
      await screen.findByText('Could not load the sign-in options'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Username or Email')).toBeInTheDocument();
  });

  test('keeps what was typed while the sign-in options are read again', async () => {
    let requests = 0;
    server.use(
      http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, async () => {
        requests += 1;
        if (requests > 1) await delay('infinite');
        return new HttpResponse(null, { status: 500 });
      }),
    );
    const user = userEvent.setup();
    render(<LoginLocalOidcSwitch callbackUrl="/" />, { wrapper });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    await user.type(screen.getByLabelText('Username or Email'), 'kaz');

    await user.click(retry);

    await waitFor(() => expect(requests).toBe(2));
    expect(screen.getByLabelText('Username or Email')).toHaveValue('kaz');
  });

  test('keeps what was typed when a second read brings providers', async () => {
    let requests = 0;
    server.use(
      http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, () => {
        requests += 1;
        return requests > 1
          ? HttpResponse.json({ oidc_providers: PROVIDERS })
          : new HttpResponse(null, { status: 500 });
      }),
    );
    const user = userEvent.setup();
    render(<LoginLocalOidcSwitch callbackUrl="/" />, { wrapper });
    const retry = await screen.findByRole('button', { name: 'Try again' });
    await user.type(screen.getByLabelText('Username or Email'), 'kaz');

    await user.click(retry);

    expect(
      await screen.findByRole('tab', {
        name: 'Login with Local',
        selected: true,
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Username or Email')).toHaveValue('kaz');
  });

  test('a provider sign-in still starting ends when its tab is left', async () => {
    let answer = () => {};
    const asked = new Promise<void>((resolve) => (answer = resolve));
    let answered = false;
    server.use(
      http.get(
        API_CONFIG_MOCKS.oidc.login.mockedUrl.replace(
          '{provider}',
          ':provider',
        ),
        async () => {
          await asked;
          answered = true;
          return HttpResponse.json({
            authorization_url: 'https://idp.example/authorize',
          });
        },
      ),
    );
    renderSwitch();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Login' }));
    await screen.findByText('Loading OIDC login');

    await user.click(screen.getByRole('tab', { name: 'Login with Local' }));
    answer();
    await waitFor(() => expect(answered).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(navigateWithReload).not.toHaveBeenCalled();
  });

  test('holds the way to a recovery token while a password sign-in is out', async () => {
    vi.mocked(signIn).mockReturnValue(new Promise(() => {}));
    server.use(
      http.get(API_CONFIG_MOCKS.auth.setupStatus.mockedUrl, () =>
        HttpResponse.json({ oidc_providers: [] }),
      ),
    );
    render(<LoginScene />, { wrapper });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Username or Email'), 'kaz');
    await user.type(screen.getByLabelText('Password'), 'kaz-password');
    const recovery = screen.getByRole('button', {
      name: 'Use a recovery token',
    });
    expect(recovery).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() => expect(recovery).toBeDisabled());
  });
});
