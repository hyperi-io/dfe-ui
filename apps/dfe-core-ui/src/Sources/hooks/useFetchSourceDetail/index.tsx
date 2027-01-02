import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { sourceVersion } from './api';

export const useFetchSourceDetail = ({
  source_name,
  source_version,
  queryEnabled = true,
  keepsPrevious = false,
}: {
  source_name: string | null;
  source_version: string | null;
  queryEnabled?: boolean;
  /** Serves the source's previous version while the next one is read. */
  keepsPrevious?: boolean;
}) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.sources.source({
      name: source_name,
      version: source_version,
    }),
    queryFn: () =>
      sourceVersion({
        pathParams: { name: source_name ?? '', version: source_version ?? '' },
      }),
    enabled: !!source_name && !!source_version && queryEnabled,
    placeholderData: (previous) =>
      keepsPrevious && previous?.source === source_name ? previous : undefined,
  });
  return { data, isLoading, error, refetch };
};
