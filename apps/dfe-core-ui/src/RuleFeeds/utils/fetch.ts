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
  const plain = every.replace(/\s/g, '');
  if (!/^(\d+[smhd])+$/i.test(plain)) return `Every ${every}`;
  const parts = [...plain.matchAll(/(\d+)([smhd])/gi)].map(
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

/** What a person does about a failed fetch. */
export const failureAdvice = (from?: string, detail?: string | null) => {
  if (detail && REFUSED.test(detail)) {
    return `Sign-in was rejected: check the feed's secret path${from === 'git' ? ' and username' : ''}.`;
  }
  if (detail && UNREACHED.test(detail)) {
    return "The source could not be reached: check the feed's location.";
  }
  return "The feed was not fetched: check the feed's settings, then fetch it again.";
};

const CRASH = /^(.+?): (\w+(?:Error|Exception): [\s\S]*)$/;

/** A file's problem as a sentence, with a parser's own text apart from it. */
export const problemWords = (problem: string) => {
  const [, file, detail] = CRASH.exec(problem) ?? [];
  return file
    ? {
        words: `${file} could not be read: correct it at the source, then fetch again.`,
        detail,
      }
    : { words: problem, detail: undefined };
};

/** A fetch turned away because another engine holds the feed. */
export const runningElsewhere = (detail?: string | null) =>
  detail === 'another engine is fetching it';

export const ALREADY_RUNNING = 'A fetch is already running';

// The engine holds a confirmed fetch only where its hash no longer matches.
const LIST_CHANGED = 'The list changed since you looked. Review it again.';

/** How a finished fetch went, from its operation. */
export const syncOutcome = (
  {
    error,
    response,
  }: {
    error?: { detail?: string | null; title: string } | null;
    response?: unknown;
  },
  confirmed = false,
): { failed: boolean; words: string; detail?: string } => {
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
  if (state === 'failed') {
    return { failed: true, words: fetchWords(state), detail };
  }
  if (confirmed && state === 'held') {
    return { failed: false, words: LIST_CHANGED };
  }
  return { failed: false, words: state ? fetchWords(state) : 'Done', detail };
};
