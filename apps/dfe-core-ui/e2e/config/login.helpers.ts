import { Locator, Page, expect } from '@playwright/test';
import { BASE_URL } from './e2e.client';

// The password the DEPLOYMENT under test actually has, never the product's own
// constant: sharing that constant made the test type the same wrong value as the
// wizard, so a rotated deployment failed both at once (dfe-ui#206).
// No default -- every deployment mints its own, so a literal here would be wrong.
export const adminPassword = (): string => {
  // The engine's own name for it, so a deployment's env file feeds the suite as it stands.
  const password =
    process.env.E2E_ADMIN_PASSWORD ||
    process.env.DFE_ENGINE_AUTH_LOCAL_ADMIN_PASSWORD;
  if (!password) {
    throw new Error(
      'E2E_ADMIN_PASSWORD is not set: put the admin password this deployment ' +
        'minted into .env.local before running the suite.',
    );
  }
  return password;
};

/** The account the journeys and fixtures act as. A stack with no e2e seed names its own in E2E_USER. */
export const suiteUser = (): string => process.env.E2E_USER || 'initial_user';

// A fresh deployment's admin must replace its issued password at first login,
// and every spec that signs the admin in after that uses this one.
export const newAdminPassword = (): string => {
  const password = process.env.E2E_ADMIN_NEW_PASSWORD;
  if (!password) {
    throw new Error(
      'E2E_ADMIN_NEW_PASSWORD is not set: the console forces the admin to ' +
        'change its issued password at first login, and the suite needs the ' +
        'password to change it to, at least 12 characters, in .env.local.',
    );
  }
  return password;
};

export const CHANGE_PASSWORD_PATH = '/change-password';

/**
 * The text field a form labels *label*. A required field's label carries the
 * form's `*` marker, before or after the words, and it is part of the
 * accessible name, so an exact match on the words alone finds nothing.
 */
export const textbox = (page: Page, label: string) =>
  page
    .getByRole('textbox', { name: label, exact: true })
    .or(page.getByRole('textbox', { name: `* ${label}`, exact: true }))
    .or(page.getByRole('textbox', { name: `${label} *`, exact: true }));

/** The console put the signed-in account on its forced password change. */
export const expectForcedPasswordChange = (page: Page) =>
  expect(page).toHaveURL((url) => url.pathname === CHANGE_PASSWORD_PATH);

/**
 * Replace the issued password from the forced change screen. The change ends
 * every session of the account, so it signs in again with the new password.
 */
export const completeForcedPasswordChange = async (
  page: Page,
  user = 'admin',
) => {
  const password = newAdminPassword();
  await textbox(page, 'Current Password').fill(adminPassword());
  await textbox(page, 'New Password').fill(password);
  await textbox(page, 'Confirm Password').fill(password);
  await page.getByRole('button', { name: 'Set password', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/login');
  await expect(page.getByText('Password changed')).toBeVisible();

  // An enabled provider offers OIDC first and keeps the local form on the other tab.
  const localTab = page.getByRole('tab', {
    name: 'Login with Local',
    exact: true,
  });
  const username = textbox(page, 'Username or Email');
  // Once the local tab is selected, the tab and the username field are both
  // present. Waiting for exactly one of them fails that page.
  await expect(localTab.or(username).first()).toBeVisible();
  if (await localTab.isVisible()) {
    await localTab.click();
  }

  await username.fill(user);
  await textbox(page, 'Password').fill(password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page).not.toHaveURL(
    (url) => url.pathname === '/login' || url.pathname === CHANGE_PASSWORD_PATH,
  );
};

/** A resolved OIDC fixture login for one provider. */
export type OidcFixture = { user: string; password: string };

const OIDC_FIXTURE_DEFAULT_USER = 'dfe-test@dfe-oidc.test';

// <PROVIDER> is the setup-status provider name uppercased: DEX, OKTA, ENTRA, GOOGLE.
const providerVar = (provider: string, suffix: string): string | undefined =>
  process.env[`DFE_OIDC_${provider.toUpperCase()}_FIXTURE_${suffix}`];

// Resolution order: per-provider override, then the generic pair, then the default.
export const oidcFixtureUser = (provider: string): string =>
  providerVar(provider, 'USER') ||
  process.env.DFE_OIDC_FIXTURE_USER ||
  OIDC_FIXTURE_DEFAULT_USER;

// No default: the shared password is pre-shared into .env.local, never baked in.
export const oidcFixturePassword = (provider: string): string | undefined =>
  providerVar(provider, 'PASSWORD') ||
  process.env.DFE_OIDC_FIXTURE_PASSWORD ||
  undefined;

// Undefined when no password resolves, so the caller skips the provider rather
// than failing a suite that a tester never configured credentials for.
export const oidcFixture = (provider: string): OidcFixture | undefined => {
  const password = oidcFixturePassword(provider);
  return password ? { user: oidcFixtureUser(provider), password } : undefined;
};

export const SOURCES_LANDING = '/sources';

/** Where a reader who cannot change sources lands while HyperDX is configured. */
export const OBSERVE_LANDING = '/observe/search';

/**
 * The console landed on *path*.
 *
 * /sources redirects to whichever source the console selects by default, so the
 * landing is asserted by path and the query left to the app.
 */
export const expectLanding = (page: Page, path: string) =>
  expect(page).toHaveURL((url) => url.pathname === path);

/** The console landed on its sources page. */
export const expectSourcesLanding = (page: Page) =>
  expectLanding(page, SOURCES_LANDING);

/**
 * The session ended and the console offered to return where it was.
 *
 * The callback carries whichever sources query the redirect produced, so it is
 * matched by prefix rather than by an encoded literal.
 */
export const expectLoggedOut = (page: Page, from = SOURCES_LANDING) =>
  expect(page).toHaveURL(
    (url) =>
      url.pathname === '/login' &&
      (url.searchParams.get('callbackUrl') ?? '').startsWith(from),
  );

/**
 * The Next dev indicator is a closed shadow host, so Playwright's click lands
 * on it while reporting the button underneath. It sits on drawer and dialog
 * submits. Production has no such host.
 */
const letClicksThroughDevIndicator = async (page: Page) => {
  await page.addInitScript(() => {
    const hide = () => {
      document.querySelectorAll('nextjs-portal').forEach((node) => {
        (node as HTMLElement).style.setProperty('pointer-events', 'none');
      });
    };
    hide();
    new MutationObserver(hide).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });
};

export const loginAs = async (
  page: Page,
  user: string,
  landing = SOURCES_LANDING,
) => {
  await letClicksThroughDevIndicator(page);
  await page.goto(`${BASE_URL}/login`);

  // An enabled provider offers OIDC first and keeps the local form on the other tab.
  const localTab = page.getByRole('tab', {
    name: 'Login with Local',
    exact: true,
  });
  const username = textbox(page, 'Username or Email');
  await expect(username.or(localTab)).toBeVisible();
  if (await localTab.isVisible()) {
    await localTab.click();
  }

  await username.fill(user);
  await textbox(page, 'Password').fill(adminPassword());
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  // Either the console lands, or the account is on an issued password and must change it first.
  // The first navigation compiles the landing page, which outlasts the default expect.
  await expect(page).toHaveURL(
    (url) => url.pathname === landing || url.pathname === CHANGE_PASSWORD_PATH,
    { timeout: 30_000 },
  );
  if (new URL(page.url()).pathname === CHANGE_PASSWORD_PATH) {
    await completeForcedPasswordChange(page, user);
  }
  await expectLanding(page, landing);
};

/** Re-enter the admin's password where a change to an account asks for it first. */
export const confirmItsYou = async (page: Page) => {
  const reauth = page.getByRole('dialog', { name: "Confirm it's you" });
  await reauth.getByLabel('Your password').fill(adminPassword());
  await reauth.getByRole('button', { name: 'Confirm', exact: true }).click();
};

/** Take an Invite user dialog on to its Organisation tab and place the account in your organisation, in *group*, since an account needs one. */
export const chooseYourOrganisation = async (
  create: Locator,
  group = 'dfe-viewers',
) => {
  await create.getByRole('button', { name: 'Next', exact: true }).click();
  await create.getByRole('radio', { name: /^Your organisation/ }).check();
  await create
    .locator('.ant-select')
    .filter({ hasText: 'Select groups' })
    .click();
  await create.page().keyboard.type(group);
  await create
    .page()
    .locator('.ant-select-dropdown .ant-select-item-option-content')
    .getByText(group, { exact: true })
    .click();
};
