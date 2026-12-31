/** Which account the suite acts as, and the password each account has now. */

/** The account `seed_setup_complete` makes. */
export const SEEDED_USER = 'initial_user';

// Every deployment mints its own password, so there is no default (dfe-ui#206).
export const adminPassword = (): string => {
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

/** The account the journeys act as. */
export const suiteUser = (): string => process.env.E2E_USER || SEEDED_USER;

const changed = new Set<string>();
let current = SEEDED_USER;
let held: { token: string; until: number } | undefined;

export const currentUser = () => current;

export const passwordFor = (user: string) =>
  changed.has(user) ? newAdminPassword() : adminPassword();

/** Make engine calls as *user* from here on. */
export const actAs = (user: string) => {
  current = user;
  held = undefined;
};

/** Back to the seeded account, so a reset is not answered with a token it ended. */
export const forgetEngineToken = () => actAs(SEEDED_USER);

/** A reset puts every account back on its first password. */
export const forgetAccounts = () => {
  changed.clear();
  forgetEngineToken();
};

export const passwordChanged = (user: string) => {
  changed.add(user);
  held = undefined;
};

/** A token for the current account, signed in again shortly before it expires. */
export const signIn = async (engineUrl: string): Promise<string> => {
  if (held && Date.now() < held.until) return held.token;
  const response = await fetch(`${engineUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: current,
      password: passwordFor(current),
    }),
  });
  if (!response.ok) {
    throw new Error(`engine login for ${current} failed (${response.status})`);
  }
  const body = (await response.json()) as Record<string, unknown>;
  if (body.password_change_required) {
    throw new Error(
      `${current} is on an issued password: sign it in to the console, change ` +
        'it, and put the new one in E2E_ADMIN_PASSWORD.',
    );
  }
  const { access_token: token, expires_in: seconds } = body;
  if (typeof token !== 'string' || typeof seconds !== 'number') {
    throw new Error(`engine login for ${current} answered no token`);
  }
  held = { token, until: Date.now() + (seconds - 60) * 1000 };
  return token;
};

/** Whether setup is finished, from a setup-status answer that has to say so. */
export const setupComplete = (status: number, json: unknown): boolean => {
  const complete = (json as { initial_setup?: { complete?: unknown } } | null)
    ?.initial_setup?.complete;
  if (status !== 200 || typeof complete !== 'boolean') {
    throw new Error(`setup-status -> ${status}: ${JSON.stringify(json)}`);
  }
  return complete;
};
