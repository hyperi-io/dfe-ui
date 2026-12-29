import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';

/** Every decision, read whole because the engine filters none of them. */
export const useDecisions = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.decisions(),
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.ruleFeeds.decisions, { signal }),
    enabled,
  });
