import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deploySource } from './api';
import { SourceDeployRequest, TSourceDeployResponse } from './types';

export const useDeploySource = ({
  onSuccess,
  onError,
}: {
  onSuccess?: (data: TSourceDeployResponse) => void;
  onError?: (error: Error) => void;
} = {}) => {
  const queryClient = useQueryClient();

  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: ({ name, version }: SourceDeployRequest) =>
      deploySource({
        pathParams: {
          name,
        },
        queryParams: {
          version,
        },
      }),
    onSuccess: (data) => {
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
    // The engine records a rejected deploy too.
    onSettled: (_data, _error, { name, version }) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.sources.source({ name, version }),
      });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.sources.default() });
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
