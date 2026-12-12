import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchInfiniteFilteredOidcProvidersPath } from './api';

/** The fields the engine sorts this list by. */
export type OidcProviderSortBy =
  components['schemas']['AuthOidcProvidersListOrderField'];

export type TListOidcProvidersResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchInfiniteFilteredOidcProvidersPath, 'get'>
>;

export type TOidcProviderListItem = TListOidcProvidersResponse['items'][number];

export interface UseFetchInfiniteFilteredOidcProvidersProps {
  search?: string;
  sort_by?: OidcProviderSortBy;
  sort_order?: 'asc' | 'desc';
  page_size?: number;
  enabled?: boolean;
}
