import { apiClient } from '@/core/config/api';
import { DfeClientRequestOptions } from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';

export const fetchReservedSourceNamesPath = API_CONFIG.sources.reservedNames;

export const fetchReservedSourceNames = (
  options: DfeClientRequestOptions<typeof fetchReservedSourceNamesPath, 'get'>,
) => apiClient.get(fetchReservedSourceNamesPath, options);
