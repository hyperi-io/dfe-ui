import type { ReviewFields } from '@/core/config/api/client.types';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteGovernanceActionApi } from './api';

export const useDeleteGovernanceAction = ({
  onSuccess,
  onError,
}: {
  onSuccess?: (response: ReviewFields | undefined) => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();

  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (name: string) =>
      deleteGovernanceActionApi({ pathParams: { name: name } }),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.governance.actions(),
      });
      onSuccess?.(response);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { mutate, isPending, error, reset };
};
