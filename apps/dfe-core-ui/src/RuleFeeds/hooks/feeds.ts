import { apiClient } from '@/core/config/api';
import { ApiError } from '@/core/config/api/client';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { invalidateRuleFeeds } from '@/RuleFeeds/hooks/invalidate';
import { runningElsewhere } from '@/RuleFeeds/utils/fetch';
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type MutationState,
} from '@tanstack/react-query';
import { useState } from 'react';

export const FEED_PAGE = 20;
export const ITEM_PAGE = 10;
const POLL_MS = 2000;
const BUSY_POLL_MS = 10_000;

export const useFeeds = (page: number, { enabled = true } = {}) =>
  useQuery({
    enabled,
    queryKey: [...QUERY_KEYS.ruleFeeds.feeds(), { page }],
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.feeds, {
        queryParams: { page_size: FEED_PAGE, skip: (page - 1) * FEED_PAGE },
        signal,
      }),
    // A fetch the page didn't start says nothing when it ends.
    refetchInterval: ({ state }) =>
      state.data?.items.some(({ last_fetch }) =>
        runningElsewhere(last_fetch?.detail),
      )
        ? BUSY_POLL_MS
        : false,
  });

/** One page of a feed's items, as the engine cuts it, read again when `revision` moves. */
export const useFeedItems = (
  name: string,
  page: number,
  { size = ITEM_PAGE, revision = '' } = {},
) =>
  useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.items(name, page), size, revision],
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.items, {
        pathParams: { name },
        queryParams: { page_size: size, skip: (page - 1) * size },
        signal,
      }),
  });

/** The engine has no such operation, as after a restart. Any other failure can pass. */
const isGone = (error: Error | null) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500;

/** Starts a fetch and polls its operation until it is done. */
export const useSyncFeed = (name: string, canWatch: boolean) => {
  const queryClient = useQueryClient();
  const mutationKey = ['rule-feed-sync', name];
  const post = (confirm?: string) =>
    apiClient.post(API_CONFIG.ruleFeeds.sync, {
      pathParams: { name },
      body: confirm ? { confirm } : undefined,
    });
  // Kept in the cache so a row paged away and back finds its operation.
  const start = useMutation({
    mutationKey,
    mutationFn: post,
    gcTime: Infinity,
  });
  const latest = useMutationState({
    filters: { mutationKey, exact: true },
    select: (mutation) =>
      mutation.state as MutationState<
        Awaited<ReturnType<typeof post>>,
        Error,
        string | undefined
      >,
  }).at(-1);
  const id = latest?.data?.name.replace(/^operations\//, '');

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
    enabled: canWatch && Boolean(id),
    refetchInterval: ({ state }) =>
      state.data?.done || isGone(state.error) ? false : POLL_MS,
    // The read that finds it done re-reads every list, so there is no other.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const done = operation.data?.done ? operation.data : undefined;
  const gone = isGone(operation.error);
  // A poll in flight clears a first read's error, so the last one is held.
  const [failure, setFailure] = useState<Error | null>(null);
  if (operation.error && operation.error !== failure) {
    setFailure(operation.error);
  }
  const failing =
    !done && !gone && operation.errorUpdatedAt > operation.dataUpdatedAt;
  const pending = latest?.status === 'pending';

  return {
    start: start.mutate,
    running: pending || (canWatch && Boolean(id) && !done && !gone),
    error: latest?.error ?? (gone ? operation.error : null),
    unread: failing ? failure : null,
    reread: () => void operation.refetch(),
    unwatched: !canWatch && Boolean(id),
    done,
    confirmed: Boolean(latest?.variables),
  };
};
