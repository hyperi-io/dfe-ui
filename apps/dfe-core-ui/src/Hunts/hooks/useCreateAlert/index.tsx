import { awaitsReview } from '@/core/components/AwaitingReview';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import {
  heldAlertLinksKey,
  type THeldAlertLink,
} from '@/Hunts/hooks/useHeldAlertLinks';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createAlert } from './api';
import { TAlertCreateRequest, TAlertCreateResponse } from './types';

export const useCreateAlert = ({
  onSuccess,
  onError,
}: {
  onSuccess?: (data: TAlertCreateResponse) => void;
  onError?: (error: Error) => void;
} = {}) => {
  const queryClient = useQueryClient();
  const { data, mutate, isPending, error } = useMutation({
    // The engine ignores a written url_scheme, so the empty default is sent.
    mutationFn: (alert: TAlertCreateRequest) =>
      createAlert({ body: { ...alert, url_scheme: '' } }),
    onSuccess: (data, alert) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.alerts.destinations(),
      });
      const hunt = alert.hunt_name;
      if (hunt && awaitsReview(data)) {
        queryClient.setQueryData<THeldAlertLink[]>(
          heldAlertLinksKey(hunt),
          (held = []) => [
            ...held.filter((link) => link.name !== alert.name),
            { name: alert.name, pr_url: data.pr_url },
          ],
        );
      }
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
  });
  return { data, mutate, isPending, error };
};
