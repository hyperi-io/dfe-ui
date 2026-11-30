import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { removeFromPagedLists } from '@/core/config/api/pagination';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteHunt } from './api';

export const useDeleteHunt = ({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useMutation({
    mutationFn: (name: string) => deleteHunt({ pathParams: { name } }),
    onSuccess: (_data, name) => {
      removeFromPagedLists(queryClient, QUERY_KEYS.hunts.default(), name);
      onSuccess?.();
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.hunts.default(),
      });
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { mutate, isPending, error };
};
