import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';

export const fetchSource = (name: string) =>
  apiClient.get(API_CONFIG.sources.source, { pathParams: { name } });
