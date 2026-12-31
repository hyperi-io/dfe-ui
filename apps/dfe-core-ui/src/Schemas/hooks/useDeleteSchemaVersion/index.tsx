import type { ReviewFields } from '@/core/config/api/client.types';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteSchemaVersion } from './api';

interface UseDeleteSchemaProps {
  onSuccess?: (response: ReviewFields | undefined) => void;
  onError?: (error: Error) => void;
}
export const useDeleteSchemaVersion = ({
  onSuccess,
  onError,
}: UseDeleteSchemaProps) => {
  const queryClient = useQueryClient();

  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: ({
      schemaPath,
      version,
    }: {
      schemaPath: string;
      version: string;
    }) =>
      deleteSchemaVersion({
        pathParams: { schema_path: schemaPath, version },
      }),
    onSuccess: (response) => {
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
