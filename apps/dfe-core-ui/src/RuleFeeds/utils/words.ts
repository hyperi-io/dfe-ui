import { formatDecimal } from '@/core/helpers/format.helpers';
import type { components } from '@repo/dfe-engine-types';
import upperFirst from 'lodash/upperFirst';

export type Decision = components['schemas']['RuleDecision'];

export const count = (value: number) => formatDecimal(value, 0);

export const severity = (level?: string | null) => upperFirst(level ?? '');

/** The states a person can act on. */
export const TO_DECIDE = [
  'noisy',
  'unmeasured',
  'version_waiting',
  'name_taken',
];

/** A held count its limit now covers, which the engine's next pass applies. */
export const awaitsPass = (matches?: number | null, limit?: number | null) =>
  typeof matches === 'number' && typeof limit === 'number' && matches <= limit;

export const overLimit = (matches?: number | null, limit?: number | null) => {
  const found =
    typeof matches === 'number' ? `${count(matches)} matches a day` : 'matches';
  if (typeof limit !== 'number') return `${found}, over its limit`;
  return awaitsPass(matches, limit)
    ? `${found}, within the limit of ${count(limit)}, not applied yet`
    : `${found}, over the limit of ${count(limit)}`;
};

const withDetail = (text: string, detail?: string) =>
  detail ? `${text}: ${detail}` : text;

/** Why a rule isn't running as asked, in plain words. */
export const decisionReason = ({
  state,
  detail,
  matches,
  limit,
}: Decision): string => {
  switch (state) {
    case 'noisy':
      return `Held: ${overLimit(matches, limit)}`;
    case 'unmeasured':
      return withDetail("Held: couldn't be measured", detail);
    case 'version_waiting':
      return typeof matches === 'number'
        ? `New version is noisier: ${overLimit(matches, limit)}. The old version still runs.`
        : `${withDetail("New version couldn't be counted", detail)}. The old version still runs.`;
    case 'name_taken':
      return withDetail('Not running: another rule has its name', detail);
    case 'waiting':
      return withDetail('Waiting', detail);
    case 'rejected':
      return withDetail('Not usable here', detail);
    default:
      return withDetail('Not running', detail);
  }
};

/** A measured count rounded up to two significant figures. */
export const roundedLimit = (matches: number) => {
  if (matches < 100) return matches;
  const step = 10 ** (String(Math.floor(matches)).length - 2);
  return Math.ceil(matches / step) * step;
};

export const isWebLink = (link: string) => /^https?:\/\//i.test(link);
