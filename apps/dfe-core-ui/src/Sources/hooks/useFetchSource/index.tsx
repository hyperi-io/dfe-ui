import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchSource } from './api';

export const useFetchSource = ({
  name,
  queryEnabled,
}: {
  name: string;
  queryEnabled: boolean;
}) => {
  const { data, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.sources.source({ name }),
    queryFn: () => fetchSource(name),
    enabled: queryEnabled,
  });
  // An old failure says nothing once the version is known another way.
  return { data, error: queryEnabled ? error : null, refetch };
};
