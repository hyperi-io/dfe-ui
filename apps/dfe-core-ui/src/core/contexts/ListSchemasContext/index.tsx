'use client';

import type {
  TSchemaListResponse,
  UseFetchInfiniteFilteredSchemasProps,
} from '@/core/hooks/useFetchInfiniteFilteredSchemas/types';

import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useFetchInfiniteFilteredSchemas } from '@/core/hooks/useFetchInfiniteFilteredSchemas';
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

interface ListSchemasQueryParams extends Omit<
  UseFetchInfiniteFilteredSchemasProps,
  'page'
> {
  schema_path?: string;
  schema_version?: string;
}

const parseFiltersFromParams = (
  params: URLSearchParams,
): ListSchemasQueryParams => {
  // Schema detail params
  const schemaParam = params.get('schema_path');
  const schema_path =
    schemaParam === null || schemaParam === '' ? undefined : schemaParam;
  const schemaVersionParam = params.get('schema_version');
  const schema_version =
    schemaVersionParam === null || schemaVersionParam === ''
      ? undefined
      : schemaVersionParam;

  // List schema filter params
  const searchParam = params.get('search');
  const search =
    searchParam === null || searchParam === '' ? undefined : searchParam;
  const sortByParam = params.get('sort_by');
  const sort_by: UseFetchInfiniteFilteredSchemasProps['sort_by'] =
    sortByParam === 'path' || sortByParam === 'updated_at'
      ? sortByParam
      : undefined;
  const sortOrderParam = params.get('sort_order');
  const sort_order: UseFetchInfiniteFilteredSchemasProps['sort_order'] =
    sortOrderParam === 'asc' || sortOrderParam === 'desc'
      ? sortOrderParam
      : undefined;
  return {
    search,
    sort_by,
    sort_order,
    schema_path,
    schema_version,
  };
};

const filtersToSearchString = (f: ListSchemasQueryParams): string => {
  const params = new URLSearchParams();
  if (f.search) params.set('search', f.search);
  if (f.sort_by) params.set('sort_by', f.sort_by);
  if (f.sort_order) params.set('sort_order', f.sort_order);
  if (f.schema_path) params.set('schema_path', f.schema_path);
  if (f.schema_version) params.set('schema_version', f.schema_version);
  return params.toString();
};

const hasSortFilters = (f: ListSchemasQueryParams) =>
  f.sort_by !== undefined || f.sort_order !== undefined;

const hasSearchFilters = (f: ListSchemasQueryParams) => f.search !== undefined;

const hasAnyFilters = (f: ListSchemasQueryParams) =>
  hasSearchFilters(f) || hasSortFilters(f);

interface ListSchemasContextValue {
  data: TSchemaListResponse;
  filters: UseFetchInfiniteFilteredSchemasProps;
  hasFilters: boolean;
  setFilters: (filters: UseFetchInfiniteFilteredSchemasProps) => void;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  fetchNextPage: () => void;
  hasNextPage: boolean;
  loadMoreRef: React.RefObject<HTMLDivElement | null>;
  isFetchingNextPage: boolean;
  selectedSchemaPath: string | null;
  selectedSchemaVersion: string | null;
  setSelectedSchema: ({
    schema_path,
    schema_version,
  }: {
    schema_path: string | null;
    schema_version: string | null;
  }) => void;
  schemaTypesScope: string[];
}

const DEFAULT_SCHEMA_LIST_RESPONSE: TSchemaListResponse = {
  items: [] as TSchemaListResponse['items'],
  objects: {} as TSchemaListResponse['objects'],
  total_size: 0,
  next_page_token: null,
};

const ListSchemasContext = createContext<ListSchemasContextValue | null>(null);

interface ListSchemasProviderProps {
  children: ReactNode;
  defaultFilters?: UseFetchInfiniteFilteredSchemasProps;
  schemaTypes: string[];
}

export const ListSchemasProvider = ({
  children,
  schemaTypes: schemaTypesScope,
  defaultFilters = {},
}: ListSchemasProviderProps) => {
  const queryClient = useQueryClient();
  const [selectedSchemaPath, setSelectedSchemaPath] = useState<string | null>(
    null,
  );
  const [selectedSchemaVersion, setSelectedSchemaVersion] = useState<
    string | null
  >(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo<UseFetchInfiniteFilteredSchemasProps>(() => {
    const urlFilters = parseFiltersFromParams(searchParams);
    return hasAnyFilters(urlFilters)
      ? urlFilters
      : { ...defaultFilters, ...urlFilters };
  }, [searchParams, defaultFilters]);

  useEffect(() => {
    const schema_path = searchParams.get('schema_path');
    const schema_version = searchParams.get('schema_version');
    startTransition(() => {
      setSelectedSchemaPath(
        schema_path && schema_path !== '' ? schema_path : null,
      );
      setSelectedSchemaVersion(
        schema_version && schema_version !== '' ? schema_version : null,
      );
    });
  }, [searchParams]);

  const hasFilters = useMemo(() => hasSearchFilters(filters), [filters]);

  const {
    data = DEFAULT_SCHEMA_LIST_RESPONSE,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    loadMoreRef,
    isFetchingNextPage,
  } = useFetchInfiniteFilteredSchemas({
    ...filters,
    schema_type: schemaTypesScope,
  });

  const handleSetFilters = useCallback(
    (newFilters: UseFetchInfiniteFilteredSchemasProps) => {
      void queryClient.cancelQueries({
        queryKey: QUERY_KEYS.schemas.default(),
        // Only the list: the open schema goes on being read.
        predicate: ({ queryKey }) => queryKey[1] !== 'definitions',
      });
      const updated: ListSchemasQueryParams = {
        ...filters,
        ...newFilters,
      };

      const query = filtersToSearchString(updated);
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [queryClient, router, pathname, filters],
  );

  const handleSetSelectedSchema = useCallback(
    ({
      schema_path,
      schema_version,
    }: {
      schema_path: string | null;
      schema_version: string | null;
    }) => {
      setSelectedSchemaPath(schema_path);
      setSelectedSchemaVersion(schema_version);
      const query = filtersToSearchString({
        ...filters,
        schema_path: schema_path ?? '',
        schema_version: schema_version ?? '',
      });
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [router, pathname, filters, setSelectedSchemaPath],
  );

  const value = useMemo<ListSchemasContextValue>(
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
      selectedSchemaPath,
      setSelectedSchema: handleSetSelectedSchema,
      selectedSchemaVersion,
      schemaTypesScope,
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
      selectedSchemaPath,
      handleSetSelectedSchema,
      selectedSchemaVersion,
      schemaTypesScope,
    ],
  );

  return (
    <ListSchemasContext.Provider value={value}>
      {children}
    </ListSchemasContext.Provider>
  );
};

export const useListSchemasContext = () => {
  const context = useContext(ListSchemasContext);
  if (!context) {
    throw new Error(
      'useListSchemasContext must be used within a ListSchemasProvider',
    );
  }
  return context;
};
