import { apiClient } from '@/core/config/api';
import {
  DfeClientOperationFor,
  DfeClientRequestBody,
} from '@/core/config/api/client.types';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { heldReviewKey } from '@/Hunts/hooks/useFetchHuntSchedule';
import { huntSchedulePath } from '@/Hunts/hooks/useFetchHuntSchedule/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';

export type THuntScheduleRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof huntSchedulePath, 'put'>
>;

/** Chooses the schedule mode, which moves every organisation's hunts. */
export const useUpdateHuntSchedule = (etag?: string | null) => {
  const queryClient = useQueryClient();
  const { notification } = App.useApp();

  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (body: THuntScheduleRequest) =>
      apiClient.put(huntSchedulePath, {
        body,
        headerParams: { 'If-Match': etag },
      }),
    // A refused write reads again too, so the next one sends the current ETag.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.governance.huntSchedule(),
      }),
    onSuccess: (state) => {
      // Every hunt's next run follows the mode.
      queryClient.invalidateQueries({ queryKey: ['hunts'] });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.gitops.log() });
      if (awaitsReview(state)) {
        queryClient.setQueryData(heldReviewKey, {
          branch: state.review_branch,
          prUrl: state.pr_url,
        });
        announceAwaitingReview(notification, reviewTitle('The hunt schedule'), {
          detail: REVIEW_DETAIL.huntSchedule,
          review: state,
        });
        return;
      }
      notification.success({
        title: 'Hunt schedule saved',
        description: 'The hunt runner uses it from its next tick.',
        placement: 'bottomRight',
      });
    },
  });

  return { mutate, isPending, error, reset };
};
