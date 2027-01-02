import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';

export type THuntTargets = Pick<
  THuntDetailResponse,
  'global_target_table_name' | 'rules'
>;

/** Each rule's results table as the runner picks it, empty for the default. */
export const huntTargets = (hunt?: THuntTargets) => {
  const shared = hunt?.global_target_table_name ?? '';
  const rules = hunt?.rules ?? [];
  return rules.length
    ? rules.map((rule) => rule.target_table_name || shared)
    : [shared];
};

/** The Detections page reads `detection` in the data database and no other. */
export const isDetectionsTable = (target: string, dataDatabase?: string) =>
  target === '' ||
  target === 'detection' ||
  target === `${dataDatabase}.detection`;

const DAY_SECONDS = 24 * 60 * 60;

/**
 * The Detections search for one run of a hunt, from its runs, newest first.
 *
 * A run reads the records loaded since the last completed run up to its own
 * fire, and a detection keeps its record's load time.
 */
export const detectionsHref = (
  huntName: string,
  runs: { fire: number; status: string }[],
  index: number,
) => {
  const { fire } = runs[index]!;
  const last = runs.slice(index + 1).find((run) => run.status === 'completed');
  const quoted = huntName.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
  const query = new URLSearchParams({
    // The search page decodes this parameter once more than the others.
    where: encodeURIComponent(`hunt_name = '${quoted}'`),
    whereLanguage: 'sql',
    from: String((last?.fire ?? fire - DAY_SECONDS) * 1000),
    to: String(fire * 1000),
    // Live mode is the search page's default and ignores the range.
    isLive: 'false',
  });
  return `/observe/hunt-results?${query.toString()}`;
};
