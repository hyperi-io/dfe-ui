import {
  announceAwaitingReview,
  awaitsReview,
  huntsReviewTitle,
  REVIEW_DETAIL,
} from '@/core/components/AwaitingReview';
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
    onSuccess: (response, org_name) => {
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
      if (response && awaitsReview(response)) {
        announceAwaitingReview(notification, huntsReviewTitle(org_name), {
          detail: REVIEW_DETAIL.orgDelete,
          review: response,
        });
      }
      onSuccess?.(response);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { mutate, isPending, error, reset };
};
