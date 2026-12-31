import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { ReviewFields } from '@/core/config/api/client.types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { linkDestination } from './api';

/** A hunt and the destination it takes on or gives up. */
export type THuntDestination = { hunt: string; destination: string };

export const useLinkDestination = ({
  onSuccess,
}: {
  onSuccess?: (data: ReviewFields | undefined) => void;
} = {}) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, error } = useMutation({
    mutationFn: ({ hunt, destination }: THuntDestination) =>
      linkDestination({ pathParams: { name: hunt, destination } }),
    // Awaited, so the dialog closes over the refreshed rows.
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.alerts.destinations(),
      });
      onSuccess?.(data as ReviewFields | undefined);
    },
  });
  return { mutate, isPending, error };
};
