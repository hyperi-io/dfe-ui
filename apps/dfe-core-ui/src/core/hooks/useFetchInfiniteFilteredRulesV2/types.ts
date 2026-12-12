import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientQueryParam,
  DfeClientRequestOptions,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchInfiniteRulesPath } from './api';

/** The severities the engine filters the rule list by. */
export type RuleSeverity = DfeClientQueryParam<
  typeof fetchInfiniteRulesPath,
  'severity'
>;

/** The fields the engine sorts this list by. */
export type RuleSortBy = components['schemas']['RulesV2ListOrderField'];

export type TRuleListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchInfiniteRulesPath, 'get'>
>;
export type TRuleListItem = TRuleListResponse['items'][number];

type RuleListRequestParams = DfeClientRequestOptions<
  typeof fetchInfiniteRulesPath,
  'get'
>['queryParams'];

export type UseFetchInfiniteFilteredRulesProps = RuleListRequestParams & {
  sort_by?: RuleSortBy;
  sort_order?: string;
};
