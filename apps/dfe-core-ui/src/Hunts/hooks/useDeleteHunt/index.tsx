import { awaitsReview } from '@/core/components/AwaitingReview';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { ReviewFields } from '@/core/config/api/client.types';
import { removeFromPagedLists } from '@/core/config/api/pagination';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteHunt } from './api';

export const useDeleteHunt = ({
  onSuccess,
  onError,
}: {
  onSuccess?: (response: ReviewFields | undefined) => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (name: string) => deleteHunt({ pathParams: { name } }),
    onSuccess: (response, name) => {
      // A held delete leaves the hunt in place until the review is merged.
      if (!awaitsReview(response)) {
        removeFromPagedLists(queryClient, QUERY_KEYS.hunts.default(), name);
        // The engine deletes the destinations only this hunt used.
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.alerts.destinations(),
        });
      }
      onSuccess?.(response);
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.hunts.default(),
      });
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { mutate, isPending, error, reset };
};
