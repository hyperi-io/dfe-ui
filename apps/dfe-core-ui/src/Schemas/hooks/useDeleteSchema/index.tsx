import { awaitsReview } from '@/core/components/AwaitingReview';
import type { ReviewFields } from '@/core/config/api/client.types';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { removeFromPagedLists } from '@/core/config/api/pagination';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteSchema } from './api';

interface UseDeleteSchemaProps {
  onSuccess?: (response: ReviewFields | undefined) => void;
  onError?: (error: Error) => void;
}
export const useDeleteSchema = ({
  onSuccess,
  onError,
}: UseDeleteSchemaProps) => {
  const queryClient = useQueryClient();

  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (schemaPath: string) =>
      deleteSchema({
        pathParams: { schema_path: schemaPath },
      }),
    onSuccess: (response, schemaPath) => {
      if (!awaitsReview(response)) {
        removeFromPagedLists(
          queryClient,
          QUERY_KEYS.schemas.default(),
          schemaPath,
        );
      }
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.schemas.default(),
      });
      onSuccess?.(response);
    },
    onError: (error) => {
      onError?.(error);
    },
  });
  return { mutate, isPending, error, reset };
};
