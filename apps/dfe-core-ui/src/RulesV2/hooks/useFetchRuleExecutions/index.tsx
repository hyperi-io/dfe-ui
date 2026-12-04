import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { getNextPageToken } from '@/core/config/api/pagination';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchRuleExecutions } from './api';
import { executionsRefreshMs } from './executionsRefresh';

/** One rule's executions, newest first, a page at a time. */
export const useFetchRuleExecutions = ({
  name,
  pageSize,
  cron,
}: {
  name?: string | null;
  pageSize?: number;
  /** The rule's cron. It sets how often these executions are read again. */
  cron?: string | string[] | null;
}) => {
  const {
    data,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: QUERY_KEYS.rulesV2.executions({ name }),
    queryFn: ({ pageParam, signal }) =>
      fetchRuleExecutions({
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
  };
};
