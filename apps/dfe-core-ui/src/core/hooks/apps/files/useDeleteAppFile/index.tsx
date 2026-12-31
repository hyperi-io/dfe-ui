import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteAppFileApi } from './api';
import { TDeleteAppFileResponse } from './types';

import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';

/** Remove a file the app consumes, and any library link that produced it. */
export const useDeleteAppFile = ({
  service,
  instance,
  setName,
  etag,
  onSuccess,
  onError,
}: {
  service: string;
  instance: string;
  setName: string;
  etag?: string | null;
  onSuccess?: (values: TDeleteAppFileResponse, filename: string) => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: (filename: string) =>
      deleteAppFileApi({
        pathParams: { service, instance, set_name: setName, filename },
        headerParams: { 'If-Match': etag },
      }),
    onSuccess: (values, filename) => {
      for (const queryKey of [
        QUERY_KEYS.apps.files({ service, instance, setName }),
        QUERY_KEYS.apps.file({ service, instance, setName }),
        QUERY_KEYS.apps.fileLinks({ service, instance, setName }),
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      onSuccess?.(values, filename);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { data, mutate, isPending, error, reset };
};
