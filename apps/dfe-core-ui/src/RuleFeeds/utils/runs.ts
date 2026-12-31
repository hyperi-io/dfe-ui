import {
  decisionReason,
  overLimit,
  type Decision,
} from '@/RuleFeeds/utils/words';
import type { components } from '@repo/dfe-engine-types';
import type { Choice } from './choice';

export type ItemRun = components['schemas']['ItemRun'];
type OrgChoice = components['schemas']['OrgChoice'];

const withDetail = (text: string, detail?: string) =>
  detail ? `${text}: ${detail}` : text;

const runReason = ({ state, detail, matches, limit }: ItemRun) => {
  switch (state) {
    case 'running':
      return 'Runs';
    case 'noisy':
      return `Held: ${overLimit(matches, limit)}`;
    case 'unmeasured':
      return withDetail("Held: couldn't be measured", detail);
    case 'stopped':
      return 'Stopped by a person';
    default:
      return withDetail('Not running', detail);
  }
};

export interface RunRow {
  source: string;
  org: string;
  state?: string;
  words: string[];
  override?: OrgChoice;
  /** Set where a higher limit would change what runs. */
  allow?: { matches?: number | null };
}

/** One row for each source and org an item was tried for or a person overrules. */
export const runRows = (
  runs: ItemRun[],
  choice: Choice | null,
  decisions: Decision[],
  untriedWords = 'No trial result',
): RunRow[] => {
  const newer = (source: string, org: string) =>
    decisions.find(
      (decision) =>
        decision.state === 'version_waiting' &&
        decision.source === source &&
        decision.org === org,
    );
  const override = (source: string, org: string) =>
    choice?.sources?.[source]?.[org];

  const tried = runs.map((run): RunRow => {
    const { source, org, state, matches } = run;
    const waiting = newer(source, org);
    const held = state === 'noisy' || state === 'unmeasured';
    return {
      source,
      org,
      state: waiting ? 'version_waiting' : state,
      words: [runReason(run), ...(waiting ? [decisionReason(waiting)] : [])],
      override: override(source, org),
      allow: waiting
        ? { matches: waiting.matches }
        : held
          ? { matches }
          : undefined,
    };
  });

  const untried = Object.entries(choice?.sources ?? {}).flatMap(
    ([source, orgs]) =>
      Object.entries(orgs)
        .filter(
          ([org]) =>
            !runs.some((run) => run.source === source && run.org === org),
        )
        .map(([org, set]): RunRow => ({
          source,
          org,
          words: [untriedWords],
          override: set,
        })),
  );

  return [...tried, ...untried];
};

/** The reasons no row of the runs table carries. */
export const otherReasons = (decisions: Decision[]) =>
  decisions.filter(
    ({ state, org }) =>
      ['waiting', 'rejected', 'name_taken'].includes(state) ||
      (state === 'version_waiting' && !org),
  );
