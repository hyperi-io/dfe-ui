import {
  announceAwaitingReview,
  awaitsReview,
  huntsReviewTitle,
  REVIEW_DETAIL,
} from '@/core/components/AwaitingReview';
import { ApiError } from '@/core/config/api/client';
import type { ReviewFields } from '@/core/config/api/client.types';
import { App } from 'antd';
import { REAUTH_HEADER } from '@/core/hooks/useReauth';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteOrganisation } from './api';

export const useDeleteOrganisation = ({
  onSuccess,
  reauth,
  onError,
}: {
  onSuccess?: (response: ReviewFields | undefined) => void;
  /** The re-auth grant the delete carries. */
  reauth?: () => string | undefined;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { notification } = App.useApp();
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (org_name: string) =>
      deleteOrganisation({
        pathParams: { name: org_name },
        headerParams: { [REAUTH_HEADER]: reauth?.() },
      }),
    // A refused delete may still have removed something, so the reads are stale either way.
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.orgs.default(),
      });
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.orgs.org(),
      });
      // An organisation's credentials count against the listeners they list.
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.ingest.listeners(),
      });
    },
    onSuccess: (response, org_name) => {
      if (response && awaitsReview(response)) {
        announceAwaitingReview(notification, huntsReviewTitle(org_name), {
          detail: REVIEW_DETAIL.orgDelete,
          review: response,
        });
      }
      onSuccess?.(response);
    },
    onError: (error, org_name) => {
      // A delete that stopped part way takes its card, and the dialog showing why, with it.
      if (error instanceof ApiError && error.status >= 500) {
        notification.error({
          title: `Deleting organisation ${org_name} did not finish`,
          description: error.message,
          placement: 'bottomRight',
          duration: 0,
        });
      }
      onError?.(error);
    },
  });

  return { mutate, isPending, error, reset };
};
