import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { awaitsPass } from '@/RuleFeeds/utils/words';
import { useQuery } from '@tanstack/react-query';

const APPLY_AGAIN_MS = 10_000;

/** Every decision, read whole because the engine filters none of them. */
export const useDecisions = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.decisions(),
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.ruleFeeds.decisions, { signal }),
    enabled,
    // The engine reports a new limit before the pass that applies it.
    refetchInterval: ({ state }) =>
      state.data?.some(
        (decision) =>
          ['noisy', 'version_waiting'].includes(decision.state) &&
          awaitsPass(decision.matches, decision.limit),
      )
        ? APPLY_AGAIN_MS
        : false,
  });
