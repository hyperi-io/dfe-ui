import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { skipToken, useQuery } from '@tanstack/react-query';
import { fetchHuntSchedule } from './api';

/** The review link a held write answered with, which a later read doesn't carry. */
export type THeldReview = { branch?: string | null; prUrl?: string | null };

// Not in QUERY_KEYS, which lists endpoints: nothing fetches this one.
export const heldReviewKey = ['hunt-schedule-review'];

/** How often a change waiting for review is read, so its notice goes once merged. */
export const HELD_POLL_MS = 60_000;

export const useFetchHuntSchedule = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.governance.huntSchedule(),
    queryFn: () => fetchHuntSchedule(),
    refetchInterval: (query) =>
      query.state.data?.data.pending_mode ? HELD_POLL_MS : false,
  });

  const { data: held } = useQuery<THeldReview>({
    queryKey: heldReviewKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const read = data?.data;
  const sameReview =
    !!read?.review_branch && held?.branch === read.review_branch;

  // `etag` goes back as If-Match on the write, which the engine refuses without.
  return {
    data:
      read && sameReview
        ? { ...read, pr_url: read.pr_url ?? held?.prUrl }
        : read,
    etag: data?.etag,
    isLoading,
    error,
    refetch,
  };
};
