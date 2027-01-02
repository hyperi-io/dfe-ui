import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchAlertDetail } from './api';

export const useFetchAlertDetail = ({ name }: { name?: string | null }) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.alerts.destination({ name }),
    queryFn: ({ signal }) =>
      fetchAlertDetail({ pathParams: { name: name ?? '' }, signal }),
    enabled: !!name,
  });

  return { data, isLoading, error, refetch };
};
