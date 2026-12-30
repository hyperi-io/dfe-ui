const STATES: Record<string, string> = {
  unchanged: 'Nothing new',
  fetched: 'Fetched',
  preview: 'Preview only',
  review: 'Waiting for review',
  waiting: 'Waiting on an earlier review',
  held: 'Held until you confirm it',
  failed: 'Failed',
  off: 'Switched off',
  busy: 'Another fetch was running',
};

export const fetchWords = (state: string) => STATES[state] ?? state;

const UNITS: Record<string, string> = {
  s: 'second',
  m: 'minute',
  h: 'hour',
  d: 'day',
};

/** A feed's interval, such as 24h or 1h30m, in words. */
export const scheduleWords = (every: string) => {
  const parts = [...every.replace(/\s/g, '').matchAll(/(\d+)([smhd])/gi)].map(
    ([, amount = '', unit = '']) => ({
      amount: Number(amount),
      unit: UNITS[unit.toLowerCase()],
    }),
  );
  const [first, ...rest] = parts;
  if (!first) return `Every ${every}`;
  if (!rest.length && first.amount === 1) return `Every ${first.unit}`;
  return `Every ${parts
    .map(({ amount, unit }) => `${amount} ${unit}${amount === 1 ? '' : 's'}`)
    .join(' ')}`;
};

const REFUSED = /No valid credentials|401 Unauthorized|403 Forbidden/i;
const UNREACHED = /Failed to resolve|Connection refused/i;

/** What to check where the source refused the sign-in or wasn't reached. */
export const fetchAdvice = (from?: string, detail?: string | null) => {
  if (!detail) return null;
  if (REFUSED.test(detail)) {
    return `Sign-in was refused: check the feed's secret path${from === 'git' ? ' and username' : ''}.`;
  }
  return UNREACHED.test(detail)
    ? "The source could not be reached: check the feed's location."
    : null;
};

/** A fetch turned away because another engine holds the feed. */
export const runningElsewhere = (detail?: string | null) =>
  detail === 'another engine is fetching it';

export const ALREADY_RUNNING = 'A fetch is already running';

/** How a finished fetch went, from its operation. */
export const syncOutcome = ({
  error,
  response,
}: {
  error?: { detail?: string | null; title: string } | null;
  response?: unknown;
}): { failed: boolean; words: string; detail?: string } => {
  if (error) {
    const words = error.detail || error.title;
    return { failed: true, words, detail: words };
  }
  const result = typeof response === 'object' && response ? response : {};
  const detail =
    'detail' in result && typeof result.detail === 'string'
      ? result.detail
      : undefined;
  if (runningElsewhere(detail)) {
    return { failed: false, words: ALREADY_RUNNING };
  }
  const state = 'state' in result ? String(result.state) : '';
  return { failed: false, words: state ? fetchWords(state) : 'Done', detail };
};
