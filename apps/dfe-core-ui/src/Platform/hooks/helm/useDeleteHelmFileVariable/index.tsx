import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { ReviewFields } from '@/core/config/api/client.types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteHelmFileVariableApi } from './api';

export const useDeleteHelmFileVariable = ({
  onSuccess,
  onError,
}: {
  onSuccess?: (response: ReviewFields | undefined) => void;
  onError?: (error: Error) => void;
} = {}) => {
  const queryClient = useQueryClient();

  const { mutate, isPending, error } = useMutation({
    mutationFn: ({ name, path }: { name: string; path: string }) =>
      deleteHelmFileVariableApi({ pathParams: { name, path } }),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.helm.fileVariables(),
      });
      onSuccess?.(response);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { mutate, isPending, error };
};
