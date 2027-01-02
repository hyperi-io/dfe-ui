import type { components } from '@repo/dfe-engine-types';

export type RuleGroup = components['schemas']['RuleGroup'];
export type RuleGroupWrite = components['schemas']['RuleGroupWrite'];

export interface GroupValues {
  name: string;
  feed: string;
  mode: 'labels' | 'listed';
  labels?: { label?: string; values?: string[] }[];
  include?: string[];
  exclude?: string[];
  orgs: string[];
}

/** Rows of one label ask for any of their values together. */
const toMatch = (rows: NonNullable<GroupValues['labels']>) => {
  // A map, since a label such as `constructor` is inherited by every object.
  const match = new Map<string, Set<string>>();
  rows.forEach(({ label, values }) => {
    if (label && values?.length) {
      match.set(label, new Set([...(match.get(label) ?? []), ...values]));
    }
  });
  return Object.fromEntries(
    [...match].map(([label, values]) => [label, [...values]]),
  );
};

/** A `match` of null picks by id alone, and an empty one picks every item. */
export const toGroup = ({
  feed,
  mode,
  labels = [],
  include = [],
  exclude = [],
  orgs = [],
}: GroupValues): RuleGroupWrite => ({
  feed,
  match: mode === 'listed' ? null : toMatch(labels),
  include,
  exclude,
  orgs,
});

export const toValues = (name: string, group: RuleGroup): GroupValues => ({
  name,
  feed: group.feed,
  mode: group.match ? 'labels' : 'listed',
  labels: Object.entries(group.match ?? {}).map(([label, values]) => ({
    label,
    values,
  })),
  include: group.include ?? [],
  exclude: group.exclude ?? [],
  orgs: group.orgs ?? [],
});

/** What a group picks, in words. */
export const picks = ({ match, include = [], exclude = [] }: RuleGroup) => {
  const labels = Object.entries(match ?? {});
  const parts = [
    ...(match && labels.length === 0 ? ['Every rule'] : []),
    ...labels.map(([label, values]) => `${label}: ${values.join(' or ')}`),
  ];
  const listed = include.length ? [`${include.length} listed by id`] : [];
  const left = exclude.length ? [`${exclude.length} left out`] : [];
  return [parts.join(', '), ...listed, ...left].filter(Boolean).join('; ');
};

/** The label values the sigma feed type uses. */
export const SIGMA_LABELS: Record<string, string[]> = {
  product: ['windows', 'linux', 'macos'],
  category: [],
  service: [],
  level: ['informational', 'low', 'medium', 'high', 'critical'],
  status: ['stable', 'test', 'experimental'],
};

/** Each label and the values seen for it, on top of the ones known already. */
export const labelValues = (
  known: Record<string, string[]>,
  items: { labels: Record<string, string> }[],
) => {
  const found = new Map(
    Object.entries(known).map(([label, values]) => [label, new Set(values)]),
  );
  items.forEach(({ labels }) =>
    Object.entries(labels).forEach(([label, value]) => {
      found.set(label, (found.get(label) ?? new Set()).add(value));
    }),
  );
  return Object.fromEntries(
    [...found].map(([label, values]) => [label, [...values]]),
  );
};
