import type { ReviewFields } from '@/core/config/api/client.types';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteAlert } from './api';

export const useDeleteAlert = ({
  onSuccess,
  onError,
}: {
  /** Told whether the change to the hunts that used it waits for review. */
  onSuccess: (data: ReviewFields | undefined) => void;
  onError: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (name: string) =>
      deleteAlert({
        pathParams: { name },
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.alerts.destinations(),
      });
      onSuccess?.(data as ReviewFields | undefined);
    },
    onError: (error) => {
      onError?.(error);
    },
  });
  return { mutate, isPending, error, reset };
};
