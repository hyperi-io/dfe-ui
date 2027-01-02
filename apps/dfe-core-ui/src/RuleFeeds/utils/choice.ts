import type { components } from '@repo/dfe-engine-types';

export type Choice = components['schemas']['RuleChoice'];
export type ChoiceWrite = components['schemas']['RuleChoiceWrite'];
type OrgChoice = components['schemas']['OrgChoice'];

export type Overrule =
  | { kind: 'allow'; source: string; org: string; matches?: number | null }
  | { kind: 'stop'; source: string; org: string; state?: string }
  | { kind: 'clear'; source: string; org: string }
  | { kind: 'off' }
  | { kind: 'on' };

/** The whole choice after `action`, or null where nothing is left to overrule. */
export const nextChoice = (
  choice: Choice | null,
  action: Overrule,
  limit?: number,
): ChoiceWrite | null => {
  const sources: Record<string, Record<string, OrgChoice>> = Object.fromEntries(
    Object.entries(choice?.sources ?? {}).map(([source, orgs]) => [
      source,
      { ...orgs },
    ]),
  );
  let off = choice?.off ?? false;

  if (action.kind === 'off' || action.kind === 'on') {
    off = action.kind === 'off';
  } else {
    const { source, org } = action;
    // A source can be named `constructor`, which every object inherits.
    const orgs = (Object.hasOwn(sources, source) && sources[source]) || {};
    if (action.kind === 'allow') orgs[org] = { limit, stop: false };
    if (action.kind === 'stop') {
      orgs[org] = { limit: orgs[org]?.limit, stop: true };
    }
    if (action.kind === 'clear') delete orgs[org];
    if (Object.keys(orgs).length === 0) delete sources[source];
    else sources[source] = orgs;
  }

  const edit = choice?.edit ?? null;
  if (!off && !edit && Object.keys(sources).length === 0) return null;
  return { off, edit, sources };
};
