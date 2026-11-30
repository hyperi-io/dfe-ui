import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { removeFromPagedLists } from '@/core/config/api/pagination';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteRule } from './api';

export const useDeleteRule = ({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useMutation({
    mutationFn: (name: string) => deleteRule({ pathParams: { name } }),
    onSuccess: (_data, name) => {
      removeFromPagedLists(queryClient, QUERY_KEYS.rulesV2.default(), name);
      onSuccess?.();
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rulesV2.default(),
      });
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rulesV2.rule(),
      });
    },
    onError: (error) => {
      onError?.(error);
    },
  });
  return { mutate, isPending, error };
};
