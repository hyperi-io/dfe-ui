import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { skipToken, useQuery } from '@tanstack/react-query';
import { fetchHuntSchedule } from './api';

/** The review link a held write answered with, which a later read doesn't carry. */
export type THeldReview = { branch?: string | null; prUrl?: string | null };

// Not in QUERY_KEYS, which lists endpoints: nothing fetches this one.
export const heldReviewKey = ['hunt-schedule-review'];

export const useFetchHuntSchedule = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.governance.huntSchedule(),
    queryFn: () => fetchHuntSchedule(),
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
