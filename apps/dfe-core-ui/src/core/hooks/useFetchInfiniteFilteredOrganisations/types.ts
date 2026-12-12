import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchOrganisationsPath } from './api';

/** The fields the engine sorts this list by. */
export type OrganisationSortBy = components['schemas']['OrgsListOrderField'];

export type TOrganisationListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchOrganisationsPath, 'get'>
>;

export type TOrganisationListSummary =
  TOrganisationListResponse['items'][number];

export interface UseFetchInfiniteFilteredOrganisationsProps {
  search?: string;
  sort_by?: OrganisationSortBy;
  sort_order?: 'asc' | 'desc';
  page_size?: number;
}
