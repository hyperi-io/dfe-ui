import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { ItemRef } from '@/RuleFeeds/hooks/url';
import { useQuery } from '@tanstack/react-query';

export const useItem = (ref: ItemRef | null) =>
  useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.item(ref?.feed, ref?.item),
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.item, {
        pathParams: { name: ref?.feed ?? '', item: ref?.item ?? '' },
        signal,
      }),
    enabled: ref !== null,
  });
