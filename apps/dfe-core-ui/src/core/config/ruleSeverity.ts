import type { RuleSeverity } from '@/core/hooks/useFetchInfiniteFilteredRulesV2/types';

/** The severities the engine's rule lists filter by. */
export const RULE_SEVERITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const satisfies readonly RuleSeverity[];

export const RULE_SEVERITY_OPTIONS: { label: string; value: RuleSeverity }[] = [
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
  { label: 'Critical', value: 'critical' },
];
