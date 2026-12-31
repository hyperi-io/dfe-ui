import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { ItemRef } from '@/RuleFeeds/hooks/url';
import { awaitsPass } from '@/RuleFeeds/utils/words';
import { useQuery } from '@tanstack/react-query';

const APPLY_AGAIN_MS = 3000;

export const useItem = (ref: ItemRef | null) =>
  useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.item(ref?.feed, ref?.item),
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.item, {
        pathParams: { name: ref?.feed ?? '', item: ref?.item ?? '' },
        signal,
      }),
    enabled: ref !== null,
    // The engine reports a new limit before the pass that applies it.
    refetchInterval: ({ state }) =>
      state.data?.runs.some(
        (run) => run.state === 'noisy' && awaitsPass(run.matches, run.limit),
      )
        ? APPLY_AGAIN_MS
        : false,
  });
