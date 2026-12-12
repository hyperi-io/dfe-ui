import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchInfiniteFieldMapsPath } from './api';

/** The fields the engine sorts this list by. */
export type FieldMapSortBy = components['schemas']['FieldMapsListOrderField'];

export type TFieldMapListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchInfiniteFieldMapsPath, 'get'>
>;

export type TFieldMapSummary = TFieldMapListResponse['items'][number];
interface FieldMapListRequestParams {
  search?: string;
  standard?: string;
  sort_by?: FieldMapSortBy;
  sort_order?: string;
  page_size?: number;
}

export type UseFetchInfiniteFilteredFieldMapsProps = Omit<
  FieldMapListRequestParams,
  'page'
>;
