'use client';

import { HUNT_SORT_FIELDS } from '@/core/config/listSortFields';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useFetchInfiniteFilteredHunts } from '@/core/hooks/useFetchInfiniteFilteredHunts';
import type {
  THuntListItem,
  THuntListResponse,
  UseFetchInfiniteFilteredHuntsProps,
} from '@/core/hooks/useFetchInfiniteFilteredHunts/types';

import { oneOf } from '@/core/utils/oneOf';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface ListHuntsQueryParams extends Omit<
  UseFetchInfiniteFilteredHuntsProps,
  'page'
> {
  name?: string;
}

const parseFiltersFromParams = (
  params: URLSearchParams,
): UseFetchInfiniteFilteredHuntsProps => {
  const searchParam = params.get('search');
  const search =
    searchParam === null || searchParam === '' ? undefined : searchParam;
  const ruleParam = params.get('rule');
  const rule = ruleParam === null || ruleParam === '' ? undefined : ruleParam;
  const sort_by = oneOf(HUNT_SORT_FIELDS, params.get('sort_by'));
  const sort_order = (params.get('sort_order') as 'asc' | 'desc') ?? undefined;
  const page_sizeParam = params.get('page_size');
  const page_size = page_sizeParam ? parseInt(page_sizeParam, 10) : undefined;
  return { search, rule, sort_by, sort_order, page_size };
};

const filtersToSearchString = (f: ListHuntsQueryParams): string => {
  const params = new URLSearchParams();
  if (f.search) params.set('search', f.search);
  if (f.rule) params.set('rule', f.rule);
  if (f.sort_by) params.set('sort_by', f.sort_by);
  if (f.sort_order) params.set('sort_order', f.sort_order);
  if (f.page_size) params.set('page_size', String(f.page_size));
  if (f.name) params.set('name', f.name);
  return params.toString();
};

const hasSortFilters = (f: ListHuntsQueryParams) =>
  f.sort_by !== undefined || f.sort_order !== undefined;

const hasSearchFilters = (f: ListHuntsQueryParams) =>
  f.search !== undefined || f.rule !== undefined;

const hasAnyFilters = (f: ListHuntsQueryParams) =>
  hasSearchFilters(f) || hasSortFilters(f);

export interface ListHuntsContextValue {
  data: THuntListResponse;
  filters: UseFetchInfiniteFilteredHuntsProps;
  hasFilters: boolean;
  setFilters: (filters: UseFetchInfiniteFilteredHuntsProps) => void;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  fetchNextPage: () => void;
  hasNextPage: boolean;
  loadMoreRef: React.RefObject<HTMLDivElement | null>;
  isFetchingNextPage: boolean;
  selectedHuntName: string | null;
  setSelectedHuntName: (name: string | null) => void;
}

const DEFAULT_HUNT_LIST_RESPONSE: THuntListResponse = {
  items: [] as THuntListItem[],
  total_size: 0,
  next_page_token: null,
};

const ListHuntsContext = createContext<ListHuntsContextValue | null>(null);

export interface ListHuntsProviderProps {
  children: ReactNode;
  defaultFilters?: UseFetchInfiniteFilteredHuntsProps;
}

export const ListHuntsProvider = ({
  children,
  defaultFilters = {},
}: ListHuntsProviderProps) => {
  const queryClient = useQueryClient();
  const [selectedHuntName, setSelectedHuntName] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo<UseFetchInfiniteFilteredHuntsProps>(() => {
    const urlFilters = parseFiltersFromParams(searchParams);
    // page_size is not a search filter, and it still has to reach the list
    // when it is the only query parameter.
    if (hasAnyFilters(urlFilters) || urlFilters.page_size !== undefined) {
      return urlFilters;
    }
    return defaultFilters;
  }, [searchParams, defaultFilters]);

  useEffect(() => {
    const name = searchParams.get('name');
    startTransition(() =>
      setSelectedHuntName(name && name !== '' ? name : null),
    );
  }, [searchParams]);

  const hasFilters = useMemo(() => hasSearchFilters(filters), [filters]);

  const {
    data = DEFAULT_HUNT_LIST_RESPONSE,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    loadMoreRef,
    isFetchingNextPage,
  } = useFetchInfiniteFilteredHunts({
    search: filters.search,
    rule: filters.rule,
    sort_by: filters.sort_by,
    sort_order: filters.sort_order,
    page_size: filters.page_size,
  });

  const handleSetFilters = useCallback(
    (newFilters: UseFetchInfiniteFilteredHuntsProps) => {
      void queryClient.cancelQueries({
        queryKey: QUERY_KEYS.hunts.default(),
        // Only the list: the open hunt goes on being read.
        predicate: ({ queryKey }) => queryKey[1] !== '{name}',
      });

      const updated: ListHuntsQueryParams = {
        ...filters,
        ...newFilters,
        name: selectedHuntName ?? undefined,
      };
      const query = filtersToSearchString(updated);
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [queryClient, router, pathname, filters, selectedHuntName],
  );

  const handleSetSelectedHuntName = useCallback(
    (name: string | null) => {
      setSelectedHuntName(name);
      const query = filtersToSearchString({
        ...filters,
        name: name ?? '',
      });
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [router, pathname, filters],
  );

  const value = useMemo<ListHuntsContextValue>(
    () => ({
      data,
      filters,
      hasFilters,
      setFilters: handleSetFilters,
      isLoading,
      isError,
      error: error ?? null,
      fetchNextPage,
      hasNextPage,
      loadMoreRef,
      isFetchingNextPage,
      selectedHuntName,
      setSelectedHuntName: handleSetSelectedHuntName,
    }),
    [
      data,
      filters,
      hasFilters,
      handleSetFilters,
      isLoading,
      isError,
      error,
      fetchNextPage,
      hasNextPage,
      loadMoreRef,
      isFetchingNextPage,
      selectedHuntName,
      handleSetSelectedHuntName,
    ],
  );

  return (
    <ListHuntsContext.Provider value={value}>
      {children}
    </ListHuntsContext.Provider>
  );
};

export const useListHuntsContext = () => {
  const context = useContext(ListHuntsContext);
  if (!context) {
    throw new Error(
      'useListHuntsContext must be used within a ListHuntsProvider',
    );
  }
  return context;
};
