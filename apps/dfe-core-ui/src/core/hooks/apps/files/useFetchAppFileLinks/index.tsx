import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchAppFileLinksApi } from './api';

/**
 * Where each linked file came from, and whether it still matches.
 *
 * `drift` is a local edit over a linked file; `outdated` is the link's target
 * having moved on since it resolved. They call for different actions, so they
 * are reported apart.
 */
export const useFetchAppFileLinks = ({
  service,
  instance,
  setName,
  queryEnabled = true,
}: {
  service: string;
  instance: string;
  setName: string;
  queryEnabled?: boolean;
}) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.apps.fileLinks({ service, instance, setName }),
    queryFn: () =>
      fetchAppFileLinksApi({
        pathParams: { service, instance, set_name: setName },
      }),
    enabled: !!service && !!instance && !!setName && queryEnabled,
    retry: false,
  });

  return { data, isLoading, error, refetch };
};
