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

/** How a finished fetch went, from its operation. */
export const syncOutcome = ({
  error,
  response,
}: {
  error?: { detail?: string | null; title: string } | null;
  response?: unknown;
}): { failed: boolean; words: string } => {
  if (error) return { failed: true, words: error.detail || error.title };
  const state =
    typeof response === 'object' && response && 'state' in response
      ? String(response.state)
      : '';
  return { failed: false, words: state ? fetchWords(state) : 'Done' };
};
