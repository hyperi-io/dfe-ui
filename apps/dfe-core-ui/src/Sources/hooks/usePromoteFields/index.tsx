import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { promoteFields } from './api';
import { TPromoteFieldRequest, TPromoteFieldResponse } from './types';

export const usePromoteFields = ({
  source_name,
  source_version,
  onSuccess,
  onError,
}: {
  source_name: string;
  source_version: string;
  onSuccess?: (data: TPromoteFieldResponse) => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();

  const { data, mutate, isPending, error } = useMutation({
    mutationFn: ({
      dry_run = true,
      ...fieldValues
    }: TPromoteFieldRequest & {
      dry_run?: boolean;
    }) =>
      promoteFields({
        pathParams: { source_name: source_name ?? '' },
        queryParams: { dry_run },
        body: fieldValues,
      }),
    onSuccess: (data, { dry_run }) => {
      // A dry run writes nothing, while a commit changes the list and the sample rows too.
      const stale =
        dry_run === false
          ? [QUERY_KEYS.sources.default(), QUERY_KEYS.schemas.default()]
          : [
              QUERY_KEYS.sources.source({
                name: source_name,
                version: source_version,
              }),
            ];
      stale.forEach((queryKey) => {
        void queryClient.invalidateQueries({ queryKey });
      });
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
  });
  return { data, mutate, isPending, error };
};
