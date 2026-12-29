import { apiClient } from '@/core/config/api';
import { ApiError } from '@/core/config/api/client';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { invalidateRuleFeeds } from '@/RuleFeeds/hooks/invalidate';
import type { ChoiceWrite } from '@/RuleFeeds/utils/choice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/** The choice on an item with its ETag, both null where there is none. */
export const useChoice = (feed: string, item: string) =>
  useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.choice(feed, item),
    queryFn: async ({ signal }) => {
      try {
        const { data, etag } = await apiClient.getWithEtag(
          API_CONFIG.ruleFeeds.choice,
          { pathParams: { name: feed, item }, signal },
        );
        return { choice: data.choice, etag };
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          return { choice: null, etag: null };
        }
        throw error;
      }
    },
    // A write sends the ETag, so it must be what the person is looking at.
    refetchOnWindowFocus: false,
    gcTime: 0,
  });

/** Writes the choice, or deletes it when `next` is null. */
export const useSaveChoice = (feed: string, item: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      next,
      etag,
    }: {
      next: ChoiceWrite | null;
      etag: string | null;
    }) => {
      const pathParams = { name: feed, item };
      return next
        ? apiClient.writeReviewable(API_CONFIG.ruleFeeds.choice, 'put', {
            pathParams,
            headerParams: etag
              ? { 'If-Match': etag }
              : { 'If-None-Match': '*' },
            body: next,
          })
        : apiClient.writeReviewable(API_CONFIG.ruleFeeds.choice, 'delete', {
            pathParams,
            headerParams: { 'If-Match': etag },
          });
    },
    onSuccess: () => invalidateRuleFeeds(queryClient),
  });
};
