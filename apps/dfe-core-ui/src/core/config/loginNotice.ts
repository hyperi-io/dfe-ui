/** Query parameter naming a notice the login page shows above the form. */
export const LOGIN_NOTICE_PARAM = 'notice';

// The query carries a key, never text, so a crafted link cannot put words on the login page.
const LOGIN_NOTICES = {
  'password-changed': {
    title: 'Password changed',
    description: 'Sign in with your new password.',
  },
  'admin-created': {
    title: 'New admin created',
    description:
      'Sign in as it with the password you chose. If you meant to reset an existing admin, check the name you typed.',
  },
  'admin-reset': {
    title: 'Admin password reset',
    description: 'Sign in as that admin with the password you chose.',
  },
  'recovery-ended': {
    title: 'The recovery session has ended',
    description: 'Sign in again if you still need to recover an admin.',
  },
} as const;

type TLoginNotice = keyof typeof LOGIN_NOTICES;

/** The login page, showing one notice. */
export const loginWithNotice = (notice: TLoginNotice): string =>
  `/login?${LOGIN_NOTICE_PARAM}=${notice}`;

/** The notice a query value names, or undefined for anything unknown. */
export const loginNotice = (
  value: string | undefined,
): (typeof LOGIN_NOTICES)[TLoginNotice] | undefined =>
  value !== undefined && Object.hasOwn(LOGIN_NOTICES, value)
    ? LOGIN_NOTICES[value as TLoginNotice]
    : undefined;
