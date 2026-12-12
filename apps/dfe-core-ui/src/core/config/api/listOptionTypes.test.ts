import type { SortActions } from '@/core/components/SortActions';
import { toOrderBy } from '@/core/config/api/pagination';
import {
  FIELD_MAP_SORT_FIELDS,
  HUNT_SORT_FIELDS,
  RULE_SORT_FIELDS,
  RULE_V2_SORT_FIELDS,
  SOURCE_SORT_FIELDS,
} from '@/core/config/listSortFields';
import { RULE_SEVERITIES } from '@/core/config/ruleSeverity';
import type { DfeClientQueryParam } from '@/core/config/api/client.types';
import type { API_CONFIG } from '@/core/config/api/endpoints';
import type { TLibraryArtifactFilters } from '@/core/hooks/library/useFetchLibraryArtifacts/types';
import type { UseFetchInfiniteFilteredFieldMapsProps } from '@/core/hooks/useFetchInfiniteFilteredFieldMaps/types';
import type { useFetchInfiniteFilteredGroupsProps } from '@/core/hooks/useFetchInfiniteFilteredGroups/types';
import type {
  HuntSortBy,
  UseFetchInfiniteFilteredHuntsProps,
} from '@/core/hooks/useFetchInfiniteFilteredHunts/types';
import type {
  RuleSortBy,
  UseFetchInfiniteFilteredRulesProps,
} from '@/core/hooks/useFetchInfiniteFilteredRules/types';
import type {
  RuleSortBy as RuleV2SortBy,
  UseFetchInfiniteFilteredRulesProps as UseFetchInfiniteFilteredRulesV2Props,
} from '@/core/hooks/useFetchInfiniteFilteredRulesV2/types';
import type { UseFetchInfiniteFilteredSourcesProps } from '@/core/hooks/useFetchInfiniteFilteredSources/types';
import { oneOf } from '@/core/utils/oneOf';
import { describe, expect, expectTypeOf, it } from 'vitest';

type FieldMapSortBy = NonNullable<
  UseFetchInfiniteFilteredFieldMapsProps['sort_by']
>;
type SourceSortBy = NonNullable<
  UseFetchInfiniteFilteredSourcesProps['sort_by']
>;

/**
 * Each `@ts-expect-error` marks a value the engine rejects. `tsc` fails the
 * line when the value starts to type check, so a spec change that widens an
 * enum is caught as well as one that narrows it.
 */
describe('list option types follow the engine spec', () => {
  it('takes a sort field from the list OrderField enum', () => {
    const rules: UseFetchInfiniteFilteredRulesV2Props = { sort_by: 'severity' };
    // @ts-expect-error path is not a field the rules-v2 list sorts by
    const badRules: UseFetchInfiniteFilteredRulesV2Props = { sort_by: 'path' };

    const sources: UseFetchInfiniteFilteredSourcesProps = {
      sort_by: 'display_name',
    };
    const badSources: UseFetchInfiniteFilteredSourcesProps = {
      // @ts-expect-error name is not a field the sources list sorts by
      sort_by: 'name',
    };

    const hunts: UseFetchInfiniteFilteredHuntsProps = {
      sort_by: 'source_table',
    };
    const badHunts: UseFetchInfiniteFilteredHuntsProps = {
      // @ts-expect-error severity is not a field the hunts list sorts by
      sort_by: 'severity',
    };

    const groups: useFetchInfiniteFilteredGroupsProps = { sort_by: 'scope' };
    const badGroups: useFetchInfiniteFilteredGroupsProps = {
      // @ts-expect-error created_at is not a field the group list sorts by
      sort_by: 'created_at',
    };

    const maps: UseFetchInfiniteFilteredFieldMapsProps = {
      sort_by: 'mapping_count',
    };
    // @ts-expect-error name is not a field the field map list sorts by
    const badMaps: UseFetchInfiniteFilteredFieldMapsProps = { sort_by: 'name' };

    expect([rules, sources, hunts, groups, maps]).toHaveLength(5);
    expect([badRules, badSources, badHunts, badGroups, badMaps]).toHaveLength(
      5,
    );
  });

  it('types toOrderBy by the list field type', () => {
    expect(toOrderBy<RuleV2SortBy>('severity', 'desc')).toBe('severity desc');
    expect(toOrderBy<RuleV2SortBy>(undefined, 'desc')).toBeUndefined();
    // @ts-expect-error path is not a rules-v2 order field
    expect(toOrderBy<RuleV2SortBy>('path')).toBe('path');
  });

  it('takes a fixed-set filter from the spec parameter', () => {
    const rules: UseFetchInfiniteFilteredRulesProps = { severity: 'critical' };
    // @ts-expect-error urgent is not a severity the engine filters by
    const badRules: UseFetchInfiniteFilteredRulesProps = { severity: 'urgent' };
    const rulesV2: UseFetchInfiniteFilteredRulesV2Props = { severity: 'low' };
    // @ts-expect-error urgent is not a severity the engine filters by
    const badV2: UseFetchInfiniteFilteredRulesV2Props = { severity: 'urgent' };

    const library: TLibraryArtifactFilters = { state: 'deprecated' };
    // @ts-expect-error archived is not an artifact state
    const badLibrary: TLibraryArtifactFilters = { state: 'archived' };

    type GroupBy = DfeClientQueryParam<
      typeof API_CONFIG.gitops.log,
      'group_by'
    >;
    const log: GroupBy = 'actor';
    // @ts-expect-error month is not a gitops log grouping
    const badLog: GroupBy = 'month';

    expect([rules, rulesV2, library, log]).toHaveLength(4);
    expect([badRules, badV2, badLibrary, badLog]).toHaveLength(4);
  });

  it('offers a sort menu option only for a field the engine sorts by', () => {
    type Menu = Parameters<typeof SortActions<RuleV2SortBy>>[0];
    const good: Menu['sortByOptions'] = [{ label: 'Name', value: 'name' }];
    const bad: Menu['sortByOptions'] = [
      // @ts-expect-error hunt_name is a rules field, not a rules-v2 field
      { label: 'Hunt', value: 'hunt_name' },
    ];
    expect([good, bad]).toHaveLength(2);
  });

  it('keeps each URL field list equal to the spec enum', () => {
    expectTypeOf<
      (typeof RULE_SORT_FIELDS)[number]
    >().toEqualTypeOf<RuleSortBy>();
    expectTypeOf<
      (typeof RULE_V2_SORT_FIELDS)[number]
    >().toEqualTypeOf<RuleV2SortBy>();
    expectTypeOf<
      (typeof FIELD_MAP_SORT_FIELDS)[number]
    >().toEqualTypeOf<FieldMapSortBy>();
    expectTypeOf<
      (typeof SOURCE_SORT_FIELDS)[number]
    >().toEqualTypeOf<SourceSortBy>();
    expectTypeOf<
      (typeof HUNT_SORT_FIELDS)[number]
    >().toEqualTypeOf<HuntSortBy>();
  });
});

describe('oneOf', () => {
  it.each([
    ['a listed value', 'high', 'high'],
    ['an unlisted value', 'urgent', undefined],
    ['an empty value', '', undefined],
    ['a null value', null, undefined],
    ['an absent value', undefined, undefined],
  ])('narrows %s', (_, value, expected) => {
    expect(oneOf(RULE_SEVERITIES, value)).toBe(expected);
  });
});
