import {
  announceAwaitingReview,
  awaitsReview,
  huntsReviewTitle,
  REVIEW_DETAIL,
} from '@/core/components/AwaitingReview';
import { App } from 'antd';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createOrganisation } from './api';
import {
  TOrganisationCreateRequestBody,
  TOrganisationCreateResponse,
} from './types';

interface UseCreateOrganisationProps {
  onSuccess?: (data: TOrganisationCreateResponse) => void;
  onError?: (error: Error) => void;
}

export const useCreateOrganisation = ({
  onSuccess,
  onError,
}: UseCreateOrganisationProps = {}) => {
  const queryClient = useQueryClient();
  const { notification } = App.useApp();
  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: (organisation: TOrganisationCreateRequestBody) =>
      createOrganisation({
        body: organisation,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.orgs.default(),
      });
      if (awaitsReview(data)) {
        announceAwaitingReview(notification, huntsReviewTitle(data.name), {
          detail: REVIEW_DETAIL.orgCreate,
          review: data,
        });
      }
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return {
    data,
    mutate,
    isPending,
    error,
    reset,
  };
};
