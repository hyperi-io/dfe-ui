import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { invalidateRuleFeeds } from '@/RuleFeeds/hooks/invalidate';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const FEED_PAGE = 20;
export const ITEM_PAGE = 10;
const POLL_MS = 2000;

export const useFeeds = (page: number) =>
  useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.feeds(), { page }],
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.feeds, {
        queryParams: { page_size: FEED_PAGE, skip: (page - 1) * FEED_PAGE },
        signal,
      }),
  });

/** One page of a feed's items, as the engine cuts it. */
export const useFeedItems = (name: string, page: number, size = ITEM_PAGE) =>
  useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.items(name, page), size],
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.items, {
        pathParams: { name },
        queryParams: { page_size: size, skip: (page - 1) * size },
        signal,
      }),
  });

/** Starts a fetch and polls its operation until it is done. */
export const useSyncFeed = (name: string) => {
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: (confirm?: string) =>
      apiClient.post(API_CONFIG.ruleFeeds.sync, {
        pathParams: { name },
        body: confirm ? { confirm } : undefined,
      }),
  });
  const id = start.data?.name.replace(/^operations\//, '');

  const operation = useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.operation(id),
    queryFn: async ({ signal }) => {
      const found = await apiClient.get(API_CONFIG.ruleFeeds.operation, {
        pathParams: { operation: id ?? '' },
        signal,
      });
      if (found.done) await invalidateRuleFeeds(queryClient);
      return found;
    },
    enabled: Boolean(id),
    refetchInterval: ({ state }) =>
      state.data?.done || state.error ? false : POLL_MS,
  });

  const done = operation.data?.done ? operation.data : undefined;

  return {
    start: start.mutate,
    running:
      start.isPending || (Boolean(id) && !done && operation.error === null),
    error: start.error ?? operation.error,
    done,
  };
};
