import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchSetupStatus } from './api';

// A fresh read is cached under its mount, so no earlier answer or request can reach it.
let freshMounts = 0;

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
  const [mount] = useState(() => ++freshMounts);
  const query = useQuery({
    queryKey: fresh
      ? [...QUERY_KEYS.auth.setupStatus(), mount]
      : QUERY_KEYS.auth.setupStatus(),
    queryFn: () => fetchSetupStatus(),
    enabled: queryEnabled,
    refetchInterval,
    ...(fresh && { gcTime: 0 }),
  });
  const { data, isFetching, refetch } = query;
  // Reading again clears the error of a read that never answered, so it is kept until this one does.
  const [lastError, setLastError] = useState(query.error);
  if (query.error && query.error !== lastError) setLastError(query.error);
  const error = query.error ?? (isFetching && !data ? lastError : null);
  // A retry after a failed first read is not a first load again.
  const isLoading = query.isLoading && !query.isFetched;
  return { data, isLoading, isFetching, error, refetch };
};
