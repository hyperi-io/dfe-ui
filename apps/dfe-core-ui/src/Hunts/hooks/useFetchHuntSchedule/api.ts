import { apiClient } from '@/core/config/api';
import {
  DfeClientOperationFor,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';

export const huntSchedulePath = API_CONFIG.governance.huntSchedule;

export type THuntScheduleState = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof huntSchedulePath, 'get'>
>;

export const fetchHuntSchedule = () => apiClient.getWithEtag(huntSchedulePath);
