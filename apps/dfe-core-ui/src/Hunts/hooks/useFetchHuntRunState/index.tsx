import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { getNextPageToken, MAX_PAGE_SIZE } from '@/core/config/api/pagination';
import { fetchInfiniteFilteredHunts } from '@/core/hooks/useFetchInfiniteFilteredHunts/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';

/** The wait between reads of a queued or running hunt when no trigger told the runner's poll period. */
export const RUN_POLL_MS = 5000;

/** Where a trigger leaves the runner's poll period for the hunt, in seconds. */
export const huntPollSecondsKey = (name?: string | null) => [
  'hunt-run-poll-seconds',
  name ?? '',
];

/**
 * Milliseconds to the next read while a run is queued or running, false once it has landed.
 * The runner's poll period is how long a queued run can wait, so it sets the pace when known.
 */
export const runPollInterval = (
  run?: { running?: boolean; run_requested?: boolean } | null,
  pollSeconds?: number,
) => {
  if (!run?.running && !run?.run_requested) {
    return false;
  }
  return pollSeconds ? Math.max(1000, pollSeconds * 1000) : RUN_POLL_MS;
};

/** The longest wait before an idle hunt is read again, and the wait once its run is overdue. */
const IDLE_MAX_POLL_MS = 3_600_000;
export const OVERDUE_POLL_MS = 30_000;

/** Milliseconds to the read that replaces an idle hunt's next run time. */
export const duePollInterval = (
  run?: {
    next_due?: number | null;
    enabled?: boolean;
    auto_disabled_at?: number | null;
  } | null,
  now = Date.now(),
) => {
  if (!run?.next_due || run.enabled === false || run.auto_disabled_at != null) {
    return false;
  }
  // Counted to the read, not the run, so a render between the two leaves it be.
  const wait = run.next_due * 1000 + RUN_POLL_MS - now;
  return wait > 0 ? Math.min(wait, IDLE_MAX_POLL_MS) : OVERDUE_POLL_MS;
};

/**
 * The hunt's run state, which the engine reports on the hunts list and not on
 * the hunt's own detail. The list is searched for the hunt's name and paged
 * until the hunt turns up. Its key sits under the
 * hunt's detail key, so refetching that hunt refetches this too.
 *
 * After a failed read the last good state stays, and is read again at the slow
 * pace. With nothing read yet, only a focus, a remount or a trigger reads again.
 */
export const useFetchHuntRunState = ({ name }: { name?: string | null }) => {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: [...QUERY_KEYS.hunts.hunt({ name }), 'run-state'],
    queryFn: async ({ signal }) => {
      let token: string | undefined;
      do {
        const page = await fetchInfiniteFilteredHunts({
          queryParams: {
            search: name ?? undefined,
            page_size: MAX_PAGE_SIZE,
            page_token: token,
          },
          signal,
        });
        const found = page.items.find((item) => item.name === name);
        if (found) return found;
        token = getNextPageToken(page);
      } while (token);
      return null;
    },
    enabled: !!name,
    refetchInterval: (query) =>
      query.state.status === 'error'
        ? query.state.data != null && OVERDUE_POLL_MS
        : runPollInterval(
            query.state.data,
            queryClient.getQueryData<number>(huntPollSecondsKey(name)),
          ) || duePollInterval(query.state.data),
  });

  return { run: data, isLoading, error };
};
