import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchApiKeysPath } from './api';

/** The fields the engine sorts this list by. */
export type ApiKeySortBy = components['schemas']['AuthApiKeysListOrderField'];

export type TApiKeysResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchApiKeysPath, 'get'>
>;

export type TApiKeysItemSummary = TApiKeysResponse['items'][number];

export interface useFetchInfiniteFilteredApiKeysProps {
  search?: string;
  sort_by?: ApiKeySortBy;
  sort_order?: 'asc' | 'desc';
  page_size?: number;
}
