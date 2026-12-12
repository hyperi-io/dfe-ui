import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientQueryParam,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchInfiniteRulesPath } from './api';

/** The severities the engine filters the rule list by. */
export type RuleSeverity = DfeClientQueryParam<
  typeof fetchInfiniteRulesPath,
  'severity'
>;

/** The fields the engine sorts this list by. */
export type RuleSortBy = components['schemas']['RulesListOrderField'];

export type TRuleListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchInfiniteRulesPath, 'get'>
>;
export type TRuleListItem = TRuleListResponse['items'][number];

interface RuleListRequestParams {
  search?: string;
  severity?: RuleSeverity;
  source?: string;
  sort_by?: RuleSortBy;
  sort_order?: string;
  page_size?: number;
}

export type UseFetchInfiniteFilteredRulesProps = Omit<
  RuleListRequestParams,
  'page'
>;
