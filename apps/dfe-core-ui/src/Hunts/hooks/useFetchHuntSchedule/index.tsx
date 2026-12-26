import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchHuntSchedule } from './api';

export const useFetchHuntSchedule = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: QUERY_KEYS.governance.huntSchedule(),
    queryFn: () => fetchHuntSchedule(),
  });

  // `etag` goes back as If-Match on the write, which the engine refuses without.
  return { data: data?.data, etag: data?.etag, isLoading, error };
};
