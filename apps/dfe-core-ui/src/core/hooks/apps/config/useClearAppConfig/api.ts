import { apiClient } from '@/core/config/api';
import { DfeClientRequestOptions } from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';

export const clearAppConfigPath = API_CONFIG.apps.config;

export const clearAppConfigApi = (
  options: DfeClientRequestOptions<typeof clearAppConfigPath, 'delete'>,
) => apiClient.delete(clearAppConfigPath, options);
