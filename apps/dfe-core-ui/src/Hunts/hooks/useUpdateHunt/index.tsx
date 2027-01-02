import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateHunt } from './api';
import { assertHuntUnchanged } from './assertHuntUnchanged';
import {
  THuntUpdateBody,
  THuntUpdateRequest,
  THuntUpdateResponse,
} from './types';

export const useUpdateHunt = ({
  name,
  onSuccess,
  onError,
  openedOn,
}: {
  name: string;
  /** The hunt as the edit opened it, compared with a fresh read before the write. */
  openedOn?: THuntDetailResponse;
  /** A promise returned here keeps the write pending until it settles. */
  onSuccess?: (data: THuntUpdateResponse) => void | Promise<void>;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: async (hunt: THuntUpdateRequest) => {
      if (openedOn) await assertHuntUnchanged(queryClient, openedOn);
      return updateHunt({
        body: hunt as THuntUpdateBody,
        pathParams: { name },
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.hunts.default(),
      });
      return onSuccess?.(data);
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
