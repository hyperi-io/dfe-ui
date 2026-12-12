import type { components } from '@repo/dfe-engine-types';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { fetchInfiniteFilteredAlertsPath } from './api';

/** The fields the engine sorts this list by. */
export type AlertSortBy = components['schemas']['AlertsDestinationsOrderField'];
export type TAlertListResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof fetchInfiniteFilteredAlertsPath, 'get'>
>;
export type TAlertListResponseItem = TAlertListResponse['items'][number];

export type UseFetchInfiniteFilteredAlertsProps = {
  search?: string;
  hunt?: string;
  page_size?: number;
  sort_by?: AlertSortBy;
  sort_order?: string;
};
