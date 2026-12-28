import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchSetupStatus } from './api';

export const useFetchSetupStatus = ({
  queryEnabled = true,
  refetchInterval,
  fresh = false,
}: {
  queryEnabled?: boolean;
  /** Take no answer from before this mount, whatever is cached. */
  fresh?: boolean;
  refetchInterval?:
    number | false | ((query?: unknown) => number | false) | undefined;
} = {}) => {
  const [mountedAt] = useState(() => Date.now());
  const query = useQuery({
    queryKey: QUERY_KEYS.auth.setupStatus(),
    queryFn: () => fetchSetupStatus(),
    enabled: queryEnabled,
    refetchInterval,
    ...(fresh && { refetchOnMount: 'always' as const }),
  });
  const { error, refetch } = query;
  if (!fresh) {
    return { data: query.data, isLoading: query.isLoading, error, refetch };
  }
  return {
    data: query.dataUpdatedAt >= mountedAt ? query.data : undefined,
    isLoading: !query.isFetchedAfterMount && !query.isPaused,
    error,
    refetch,
  };
};
