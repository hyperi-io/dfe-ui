import type { FieldMapSortBy } from '@/core/hooks/useFetchInfiniteFilteredFieldMaps/types';
import type { HuntSortBy } from '@/core/hooks/useFetchInfiniteFilteredHunts/types';
import type { RuleSortBy } from '@/core/hooks/useFetchInfiniteFilteredRules/types';
import type { RuleSortBy as RuleV2SortBy } from '@/core/hooks/useFetchInfiniteFilteredRulesV2/types';
import type { SourceSortBy } from '@/core/hooks/useFetchInfiniteFilteredSources/types';

/** The fields a list URL may sort by, each a member of the engine's `<OperationId>OrderField` enum for that list. */
export const RULE_SORT_FIELDS = [
  'created_at',
  'display_name',
  'hunt_name',
  'name',
  'severity',
  'source',
] as const satisfies readonly RuleSortBy[];

export const RULE_V2_SORT_FIELDS = [
  'created_at',
  'description',
  'display_name',
  'name',
  'severity',
] as const satisfies readonly RuleV2SortBy[];

export const HUNT_SORT_FIELDS = [
  'display_name',
  'name',
  'source_table',
  'target_table',
] as const satisfies readonly HuntSortBy[];

export const FIELD_MAP_SORT_FIELDS = [
  'mapping_count',
  'source',
  'standard',
] as const satisfies readonly FieldMapSortBy[];

export const SOURCE_SORT_FIELDS = [
  'current',
  'deployed_version',
  'display_name',
  'enabled',
  'source',
  'updated_at',
] as const satisfies readonly SourceSortBy[];
