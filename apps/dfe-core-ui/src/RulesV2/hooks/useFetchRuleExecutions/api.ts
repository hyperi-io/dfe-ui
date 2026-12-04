import { apiClient } from '@/core/config/api';
import { DfeClientRequestOptions } from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';

export const fetchRuleExecutionsPath = API_CONFIG.rulesV2.executions;

export const fetchRuleExecutions = (
  options?: DfeClientRequestOptions<typeof fetchRuleExecutionsPath, 'get'>,
) => apiClient.get(fetchRuleExecutionsPath, options);
