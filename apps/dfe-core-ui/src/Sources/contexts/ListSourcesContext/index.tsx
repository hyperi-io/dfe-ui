'use client';

import { SOURCE_SORT_FIELDS } from '@/core/config/listSortFields';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useFetchInfiniteFilteredSources } from '@/core/hooks/useFetchInfiniteFilteredSources';
import type {
  TSourceListResponse,
  UseFetchInfiniteFilteredSourcesProps,
} from '@/core/hooks/useFetchInfiniteFilteredSources/types';

import { oneOf } from '@/core/utils/oneOf';
import { useFetchSource } from '@/Sources/hooks/useFetchSource';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface ListSourcesQueryParams extends Omit<
  UseFetchInfiniteFilteredSourcesProps,
  'page'
> {
  source_name?: string;
  source_version?: string;
}

const parseFiltersFromParams = (
  params: URLSearchParams,
): UseFetchInfiniteFilteredSourcesProps => {
  const searchParam = params.get('search');
  const search =
    searchParam === null || searchParam === '' ? undefined : searchParam;
  const statusParam = params.get('status');
  const status =
    statusParam === 'enabled'
      ? 'enabled'
      : statusParam === 'disabled'
        ? 'disabled'
        : undefined;
  const sort_by = oneOf(SOURCE_SORT_FIELDS, params.get('sort_by'));
  const sort_order = params.get('sort_order') ?? undefined;
  return { search, status, sort_by, sort_order };
};

/**
 * The query string for a set of filters, keeping every parameter they do not own.
 *
 * `tab` belongs to the source detail, not to this list: rebuilding the query
 * from the filters alone dropped it, so selecting a version sent the reader
 * back to the first tab.
 */
const filtersToSearchString = (
  f: ListSourcesQueryParams,
  keep?: URLSearchParams,
): string => {
  const params = new URLSearchParams(keep);
  for (const owned of [
    'search',
    'status',
    'sort_by',
    'sort_order',
    'source_name',
    'source_version',
  ]) {
    params.delete(owned);
  }
  if (f.search) params.set('search', f.search);
  if (f.status !== undefined) params.set('status', f.status);
  if (f.sort_by) params.set('sort_by', f.sort_by);
  if (f.sort_order) params.set('sort_order', f.sort_order);
  if (f.source_name) params.set('source_name', f.source_name);
  if (f.source_version) params.set('source_version', f.source_version);
  return params.toString();
};

const hasSortFilters = (f: ListSourcesQueryParams) =>
  f.sort_by !== undefined || f.sort_order !== undefined;

const hasSearchFilters = (f: ListSourcesQueryParams) =>
  f.search !== undefined || f.status !== undefined;

const hasAnyFilters = (f: ListSourcesQueryParams) =>
  hasSearchFilters(f) || hasSortFilters(f);

export interface ListSourcesContextValue {
  data: TSourceListResponse;
  filters: UseFetchInfiniteFilteredSourcesProps;
  hasFilters: boolean;
  setFilters: (filters: UseFetchInfiniteFilteredSourcesProps) => void;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  fetchNextPage: () => void;
  hasNextPage: boolean;
  loadMoreRef: React.RefObject<HTMLDivElement | null>;
  isFetchingNextPage: boolean;
  selectedSourceName: string | null;
  /** True while no source is named in the URL, so `selectedSourceName` is the fallback and not the reader's pick. */
  isDefaultSelection: boolean;
  selectedSourceVersion: string | null;
  /** True while the URL names no version, so the selected one is whichever is current. */
  followsCurrentVersion: boolean;
  /** Why the current version of a source the list doesn't carry couldn't be read. */
  errorSelectedVersion: Error | null;
  retrySelectedVersion: () => void;
  setSelectedSource: ({
    source_name,
    source_version,
    tab,
  }: {
    source_name: string | null;
    source_version: string | null;
    /**
     * Detail tab to land on. Omit to keep the current tab, including when the
     * source changes; pass a key to open that tab (e.g. undeployed → buildDeploy).
     */
    tab?: string;
  }) => void;
}

const DEFAULT_SOURCE_LIST_RESPONSE: TSourceListResponse = {
  items: [] as TSourceListResponse['items'],
  objects: {},
  total_size: 0,
  next_page_token: null,
};

const sourceNameIn = (params: URLSearchParams) =>
  params.get('source_name') || 'main';

const sourceVersionIn = (params: URLSearchParams) =>
  params.get('source_version') || null;

const ListSourcesContext = createContext<ListSourcesContextValue | null>(null);

export interface ListSourcesProviderProps {
  children: ReactNode;
  defaultFilters?: UseFetchInfiniteFilteredSourcesProps;
}

export const ListSourcesProvider = ({
  children,
  defaultFilters = {},
}: ListSourcesProviderProps) => {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  // The URL is read while rendering: one render on `main` and the detail tabs drop a linked `tab`.
  const urlQuery = searchParams.toString();
  const [appliedQuery, setAppliedQuery] = useState(urlQuery);
  const [selectedSourceName, setSelectedSourceName] = useState(() =>
    sourceNameIn(searchParams),
  );
  const [urlSourceVersion, setUrlSourceVersion] = useState(() =>
    sourceVersionIn(searchParams),
  );
  if (appliedQuery !== urlQuery) {
    setAppliedQuery(urlQuery);
    setSelectedSourceName(sourceNameIn(searchParams));
    setUrlSourceVersion(sourceVersionIn(searchParams));
  }
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo<UseFetchInfiniteFilteredSourcesProps>(() => {
    const urlFilters = parseFiltersFromParams(searchParams);
    return hasAnyFilters(urlFilters)
      ? urlFilters
      : { ...defaultFilters, ...urlFilters };
  }, [searchParams, defaultFilters]);

  const isDefaultSelection = !searchParams.get('source_name');

  const hasFilters = useMemo(() => hasSearchFilters(filters), [filters]);

  const {
    data = DEFAULT_SOURCE_LIST_RESPONSE,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    loadMoreRef,
    isFetchingNextPage,
  } = useFetchInfiniteFilteredSources(filters);

  // A source named with no version opens at its current one, and waits (null) until that is known.
  const listedVersion =
    urlSourceVersion ??
    data.items.find((source) => source.name === selectedSourceName)?.current;
  // The list is paged and filtered, so a source it doesn't carry is read by name.
  const {
    data: namedSource,
    error: errorSelectedVersion,
    refetch: refetchNamedSource,
  } = useFetchSource({
    name: selectedSourceName,
    queryEnabled: !listedVersion && !isLoading,
  });
  const selectedSourceVersion = listedVersion ?? namedSource?.current ?? null;

  const retrySelectedVersion = useCallback(() => {
    void refetchNamedSource();
  }, [refetchNamedSource]);

  const handleSetFilters = useCallback(
    (newFilters: UseFetchInfiniteFilteredSourcesProps) => {
      void queryClient.cancelQueries({
        queryKey: QUERY_KEYS.sources.default(),
        // Only the list: the open source goes on being read.
        predicate: ({ queryKey }) => queryKey[1] !== '{name}',
      });
      const updated: ListSourcesQueryParams = {
        ...filters,
        ...newFilters,
      };

      // Filtering the list leaves the open source, version and tab where they are.
      const keep = new URLSearchParams(searchParams.toString());
      const query = filtersToSearchString(
        {
          ...updated,
          source_name: keep.get('source_name') ?? undefined,
          source_version: keep.get('source_version') ?? undefined,
        },
        keep,
      );
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [queryClient, router, pathname, filters, searchParams],
  );

  const handleSetSelectedSource = useCallback(
    ({
      source_name,
      source_version,
      tab,
    }: {
      source_name: string | null;
      source_version: string | null;
      tab?: string;
    }) => {
      setSelectedSourceName(source_name ?? 'main');
      setUrlSourceVersion(source_version);
      const keep = new URLSearchParams(searchParams.toString());
      // The reader's tab stays across sources and versions. The detail view
      // drops it and opens Flow when this source does not show that tab. An
      // explicit tab (undeployed → buildDeploy) replaces it.
      if (tab !== undefined) {
        keep.set('tab', tab);
      }
      const query = filtersToSearchString(
        {
          ...filters,
          source_name: source_name ?? '',
          source_version: source_version ?? '',
        },
        keep,
      );
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [
      router,
      pathname,
      filters,
      searchParams,
      setSelectedSourceName,
      setUrlSourceVersion,
    ],
  );

  const value = useMemo<ListSourcesContextValue>(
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
      selectedSourceName,
      isDefaultSelection,
      setSelectedSource: handleSetSelectedSource,
      selectedSourceVersion,
      followsCurrentVersion: !urlSourceVersion,
      errorSelectedVersion,
      retrySelectedVersion,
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
      selectedSourceName,
      isDefaultSelection,
      handleSetSelectedSource,
      selectedSourceVersion,
      urlSourceVersion,
      errorSelectedVersion,
      retrySelectedVersion,
    ],
  );

  return (
    <ListSourcesContext.Provider value={value}>
      {children}
    </ListSourcesContext.Provider>
  );
};

export const useListSourcesContext = () => {
  const context = useContext(ListSourcesContext);
  if (!context) {
    throw new Error(
      'useListSourcesContext must be used within a ListSourcesProvider',
    );
  }
  return context;
};
