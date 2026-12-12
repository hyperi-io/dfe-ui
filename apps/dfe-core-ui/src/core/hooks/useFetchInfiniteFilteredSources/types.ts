import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchSourcesPath } from './api';

/** The fields the engine sorts this list by. */
export type SourceSortBy = components['schemas']['SourcesListOrderField'];

export type TSourceListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchSourcesPath, 'get'>
>;

export type TSourceSummary = TSourceListResponse['objects'];
export type TSourceListSummary = TSourceListResponse['items'][number];
interface SourceListRequestParams {
  search?: string;
  status?: 'enabled' | 'disabled';
  sort_by?: SourceSortBy;
  sort_order?: string;
  page_size?: number;
}

export type UseFetchInfiniteFilteredSourcesProps = Omit<
  SourceListRequestParams,
  'page'
>;
