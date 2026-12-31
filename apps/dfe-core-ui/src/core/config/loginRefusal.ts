/** What the login page says about a sign-in the engine refused. */
export type TLoginRefusal = { title: string; description: string };

// The engine hands back a code, never text, so a crafted link cannot put words on the login page.
const LOGIN_REFUSALS: Record<string, TLoginRefusal> = {
  no_role_granted: {
    title: 'No access to DFE yet',
    description:
      'You signed in, but none of your identity provider groups is linked to a DFE role. Ask a DFE administrator to link one. To sign in as someone else, sign out of your identity provider first.',
  },
  account_disabled: {
    title: 'Account disabled',
    description:
      'Your DFE account is disabled. Ask a DFE administrator to enable it.',
  },
  account_blocked: {
    title: 'Account blocked',
    description:
      'Your DFE account is blocked. Ask a DFE administrator to unblock it.',
  },
  email_held: {
    title: 'Email already in use',
    description:
      "Another DFE account already uses your email and this identity provider isn't trusted to sign in to it. Ask a DFE administrator to add your email domain to the provider's trusted domains.",
  },
  email_untrusted: {
    title: 'Email domain not trusted',
    description:
      "Your identity provider didn't send a verified email in a domain DFE trusts it for. Ask a DFE administrator to add your email domain to the provider's trusted domains.",
  },
  service_unavailable: {
    title: 'Sign-in not recorded',
    description: 'DFE could not record the sign-in. Try again in a moment.',
  },
  link_required: {
    title: 'Link your sign-in',
    description:
      'Your identity provider email matches a DFE account. Sign in again through your identity provider from this page to link them.',
  },
  link_ticket_invalid: {
    title: 'Link expired',
    description:
      'The link to your DFE account expired. Sign in again through your identity provider.',
  },
  link_stale: {
    title: 'Account changed',
    description:
      'The DFE account changed while you were linking it. Sign in again through your identity provider.',
  },
  engine_timeout: {
    title: 'Sign-in timed out',
    description:
      'The DFE engine took too long to answer. Sign in again in a moment.',
  },
};

/** Thrown in place of a code from the engine when its answer doesn't come in time. */
export const ENGINE_TIMEOUT_CODE = 'engine_timeout';

const UNRECOGNISED_REFUSAL: TLoginRefusal = {
  title: 'Sign-in failed',
  description:
    'DFE did not accept the sign-in from your identity provider. Try again, or ask a DFE administrator to check the engine log.',
};

/** The words for a refusal code; any code without its own words gets the general failure. */
export const loginRefusal = (code: string): TLoginRefusal =>
  Object.hasOwn(LOGIN_REFUSALS, code)
    ? (LOGIN_REFUSALS[code] ?? UNRECOGNISED_REFUSAL)
    : UNRECOGNISED_REFUSAL;
