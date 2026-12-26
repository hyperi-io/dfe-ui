import { apiClient } from '@/core/config/api';
import { DfeClientRequestOptions } from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';

export const huntDestinationPath = API_CONFIG.hunts.alertDestination;

export const linkDestination = (
  options: DfeClientRequestOptions<typeof huntDestinationPath, 'put'>,
) => apiClient.writeReviewable(huntDestinationPath, 'put', options);

export const unlinkDestination = (
  options: DfeClientRequestOptions<typeof huntDestinationPath, 'delete'>,
) => apiClient.writeReviewable(huntDestinationPath, 'delete', options);
