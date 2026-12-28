import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchSetupStatus } from './api';

export const useFetchSetupStatus = ({
  queryEnabled = true,
  refetchInterval,
  fresh = false,
}: {
  queryEnabled?: boolean;
  /** Loading until this mount has asked, whatever is cached. */
  fresh?: boolean;
  refetchInterval?:
    number | false | ((query?: unknown) => number | false) | undefined;
} = {}) => {
  const { data, isLoading, isFetchedAfterMount, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.auth.setupStatus(),
    queryFn: () => fetchSetupStatus(),
    enabled: queryEnabled,
    refetchInterval,
    ...(fresh && { refetchOnMount: 'always' as const }),
  });
  return {
    data,
    isLoading: isLoading || (fresh && !isFetchedAfterMount),
    error,
    refetch,
  };
};
