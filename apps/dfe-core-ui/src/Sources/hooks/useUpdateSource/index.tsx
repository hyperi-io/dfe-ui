import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateSource } from './api';
import { assertSourceUnchanged } from './assertSourceUnchanged';
import { TSourceUpdateRequestBody, TSourceUpdateResponse } from './types';

export const UPDATE_SOURCE_MUTATION_KEY = ['updateSource'];

interface UseUpdateSourceProps {
  /** The version the write was built from. The engine takes no precondition, so it is read again first. */
  openedOn?: TSourceVersionDetail;
  onSuccess?: (data: TSourceUpdateResponse) => void;
  onError?: (error: Error) => void;
}

export const useUpdateSource = ({
  openedOn,
  onSuccess,
  onError,
}: UseUpdateSourceProps = {}) => {
  const queryClient = useQueryClient();

  const { mutate, isPending, error, reset } = useMutation({
    mutationKey: UPDATE_SOURCE_MUTATION_KEY,
    mutationFn: async (source: TSourceUpdateRequestBody) => {
      if (openedOn) await assertSourceUnchanged(queryClient, openedOn);
      return updateSource({
        body: source,
        pathParams: { name: source.source ?? '' },
      });
    },
    onSuccess: (data) => {
      Promise.all([
        void queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.sources.source({
            name: data.source,
            version: data.current,
          }),
        }),
        void queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.sources.default(),
        }),
        void queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.schemas.sampleRows({
            source_name: data.source,
            version: data.current,
          }),
        }),
      ]);
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return {
    mutate,
    isPending,
    error,
    reset,
  };
};
