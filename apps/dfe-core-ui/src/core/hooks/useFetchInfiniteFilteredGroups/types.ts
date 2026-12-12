import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchGroupsPath } from './api';

/** The fields the engine sorts this list by. */
export type GroupSortBy = components['schemas']['AuthGroupsListOrderField'];

export type TGroupsResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchGroupsPath, 'get'>
>;

export type TGroupsItemSummary = TGroupsResponse['items'][number];

export interface useFetchInfiniteFilteredGroupsProps {
  search?: string;
  sort_by?: GroupSortBy;
  sort_order?: 'asc' | 'desc';
  page_size?: number;
}
