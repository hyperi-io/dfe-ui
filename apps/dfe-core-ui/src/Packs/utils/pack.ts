import type { components } from '@repo/dfe-engine-types';

type Schemas = components['schemas'];

/** The spec leaves `orgs` optional, and a pack that names none has none. */
type Answered = { orgs: string[] };
export const withOrgs = <T extends { orgs?: string[] }>(pack: T) => ({
  ...pack,
  orgs: pack.orgs ?? [],
});
export type PackSummary = Schemas['PackSummary'] & Answered;
export type PackDetail = Schemas['PackDetail'] & Answered;
export type PackObject = Schemas['PackObject'];
export type PackParameter = Schemas['PackParameter'];
export type PackChange = Schemas['PackChangeResponse'];
export type ChangeName = PackChange['change'];

/** Listed with the state a person must act on first. */
const STATES = {
  problem: { label: 'Problem', color: 'error' },
  review: { label: 'Waiting for review', color: 'warning' },
  update: { label: 'Update available', color: 'processing' },
  installed: { label: 'Installed', color: 'success' },
  available: { label: 'Available', color: 'default' },
} as const;

const stateKey = (pack: PackSummary): keyof typeof STATES => {
  if (pack.problem) return 'problem';
  if (pack.review) return 'review';
  if (pack.update_available) return 'update';
  return pack.installed_version ? 'installed' : 'available';
};

export const packState = (pack: PackSummary) => STATES[stateKey(pack)];

export const byUrgency = (packs: PackSummary[]) => {
  const order = Object.keys(STATES);
  return [...packs].sort(
    (a, b) => order.indexOf(stateKey(a)) - order.indexOf(stateKey(b)),
  );
};

export const packTitle = (pack: { name: string; title?: string }) =>
  pack.title || pack.name;

/** A parameter's value in words. */
export const shownValue = (value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const text = Array.isArray(value) ? value.join(', ') : String(value);
  return text || 'none';
};

const KINDS: Record<string, string> = {
  sources: 'Sources',
  rules: 'Rules',
  feeds: 'Rule feeds',
  rule_groups: 'Rule groups',
  hunts: 'Hunts',
  'console/dashboards': 'Dashboards',
  'console/searches': 'Searches',
  helmvars: 'App settings',
};

export const kindWords = (kind: string) => KINDS[kind] ?? kind;

export const byKind = <T extends { kind: string }>(items: T[]) => {
  const order = Object.keys(KINDS);
  return [...new Set(items.map(({ kind }) => kind))]
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .map((kind) => ({
      kind,
      items: items.filter((item) => item.kind === kind),
    }));
};
