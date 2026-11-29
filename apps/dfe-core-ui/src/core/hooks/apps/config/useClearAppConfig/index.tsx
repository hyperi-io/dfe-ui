import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clearAppConfigApi } from './api';

import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';

/**
 * Put options back to the app's default by removing them from the overlay.
 *
 * Each path is the one the config read reports, `config.<option>` or
 * `extraEnv.<NAME>`. A cleared option reads back with provenance `default`,
 * where writing the default back would leave an override that only matches it
 * today. A path the overlay does not hold commits nothing.
 *
 * Pass the `etag` from the paired read to have the clear refused if the deploy
 * repo moved since.
 */
export const useClearAppConfig = ({
  service,
  instance,
  etag,
}: {
  service: string;
  instance: string;
  etag?: string | null;
}) => {
  const queryClient = useQueryClient();
  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: (paths: string[]) =>
      clearAppConfigApi({
        queryParams: { path: paths },
        pathParams: { service, instance },
        headerParams: { 'If-Match': etag },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.apps.config({ service, instance }),
      });
    },
  });

  return { data, mutate, isPending, error, reset };
};
