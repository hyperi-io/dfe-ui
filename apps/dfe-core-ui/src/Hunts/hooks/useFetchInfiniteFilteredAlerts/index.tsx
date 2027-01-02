import { getNextPageToken, toOrderBy } from '@/core/config/api/pagination';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useDebounce } from '@/core/hooks/useDebounce';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { fetchInfiniteFilteredAlerts } from './api';
import { UseFetchInfiniteFilteredAlertsProps } from './types';

const SEARCH_DEBOUNCE_MS = 300;

/** useFetchInfiniteFilteredAlerts props */
/**
 * @param search - The search query to filter the alerts by name and description.
 * @param hunt - The hunt to filter the alerts by.
 * @param sort_by - The field to sort the alerts by (enabled, name).
 * @param sort_order - The order to sort the alerts by.
 * @param page_size - The number of alerts to fetch per page.
 */
/**
 * @returns A list of alerts.
 */
export const useFetchInfiniteFilteredAlerts = ({
  search,
  hunt,
  page_size,
  sort_by,
  sort_order,
}: UseFetchInfiniteFilteredAlertsProps = {}) => {
  const debouncedSearch = useDebounce(search ?? '', SEARCH_DEBOUNCE_MS);

  const {
    data,
    dataUpdatedAt,
    isLoading,
    isError,
    isLoadingError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isPending,
  } = useInfiniteQuery({
    queryKey: QUERY_KEYS.alerts.destinations({
      search: debouncedSearch,
      hunt,
      sort_by,
      sort_order,
      page_size,
    }),
    queryFn: async ({ pageParam, signal }) =>
      fetchInfiniteFilteredAlerts({
        queryParams: {
          search: debouncedSearch || undefined,
          hunt: hunt || undefined,
          order_by: toOrderBy(sort_by, sort_order),
          page_token: pageParam,
          page_size,
        },
        signal,
      }),
    getNextPageParam: getNextPageToken,
    initialPageParam: undefined as string | undefined,
  });

  const flattenedData = useMemo(() => {
    if (!data?.pages?.length) {
      return {
        items: [],
        total_size: 0,
        next_page_token: null,
      };
    }

    const allItems = data.pages.flatMap((page) => page.items || []);
    return {
      ...data.pages[0],
      items: allItems,
    };
  }, [data]);

  const loadMoreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        // A next page asked for during a refresh would cancel it.
        if (first.isIntersecting && hasNextPage && !isFetching) {
          void fetchNextPage();
        }
      },
      { threshold: 0.1 },
    );

    const currentRef = loadMoreRef.current;
    if (currentRef) {
      observer.observe(currentRef);
    }

    return () => {
      if (currentRef) {
        observer.unobserve(currentRef);
      }
    };
  }, [fetchNextPage, hasNextPage, isFetching]);

  return {
    data: flattenedData,
    dataUpdatedAt,
    isPending,
    isLoading,
    isError,
    isLoadingError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    loadMoreRef,
    isFetchingNextPage,
  };
};
