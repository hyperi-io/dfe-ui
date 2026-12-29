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

const REFUSED = /No valid credentials|401 Unauthorized|403 Forbidden/i;

/** What to check where the source refused the sign-in, else null. */
export const signInAdvice = (from?: string, detail?: string | null) =>
  detail && REFUSED.test(detail)
    ? `Sign-in was refused: check the feed's secret path${from === 'git' ? ' and username' : ''}.`
    : null;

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
