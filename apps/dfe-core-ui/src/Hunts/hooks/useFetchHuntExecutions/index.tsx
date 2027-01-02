import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { getNextPageToken } from '@/core/config/api/pagination';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchHuntExecutions } from './api';
import { executionsRefreshMs } from './executionsRefresh';

/** One hunt's executions, newest first, a page at a time. */
export const useFetchHuntExecutions = ({
  name,
  pageSize,
  cron,
}: {
  name?: string | null;
  pageSize?: number;
  /** The hunt's cron. It sets how often these fires are read again. */
  cron?: string | string[] | null;
}) => {
  const {
    data,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
  } = useInfiniteQuery({
    queryKey: QUERY_KEYS.hunts.huntExecutions({ name }),
    queryFn: ({ pageParam, signal }) =>
      fetchHuntExecutions({
        pathParams: { name: name ?? '' },
        queryParams: { page_size: pageSize, page_token: pageParam },
        signal,
      }),
    getNextPageParam: getNextPageToken,
    initialPageParam: undefined as string | undefined,
    enabled: !!name,
    refetchInterval: executionsRefreshMs(cron),
  });

  const items = useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data],
  );

  return {
    data: items,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
  };
};
