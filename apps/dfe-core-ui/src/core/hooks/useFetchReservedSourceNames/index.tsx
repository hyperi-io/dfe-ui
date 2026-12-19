import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchReservedSourceNames } from './api';

/** The engine's page ceiling: the core schema owns a few dozen tables, so one page holds them all. */
const RESERVED_NAMES_PAGE_SIZE = 1000;

/**
 * The names a source may not take, because the core schema owns a table of
 * that name. The engine refuses a save with one, so a failed read only costs
 * the early warning.
 */
export const useFetchReservedSourceNames = ({
  enabled = true,
}: { enabled?: boolean } = {}) => {
  const { data } = useQuery({
    queryKey: QUERY_KEYS.sources.reservedNames(),
    enabled,
    // Fixed for the life of a deployment: it changes only with the engine release.
    staleTime: Infinity,
    queryFn: ({ signal }) =>
      fetchReservedSourceNames({
        queryParams: { page_size: RESERVED_NAMES_PAGE_SIZE },
        signal,
      }),
  });

  return { data: data?.items };
};
