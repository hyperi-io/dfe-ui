import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';

/** Every destination, for choosing one a hunt does not use yet. */
export const useAllDestinations = ({ enabled }: { enabled: boolean }) =>
  useQuery({
    // Under the destinations' key, so a write refreshes it with the lists.
    queryKey: [...QUERY_KEYS.alerts.destinations(), 'all'],
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.alerts.destinations, { signal }),
    enabled,
  });

/**
 * Who uses one destination, read again when a dialog or form opens on it. A hunt
 * whose add waits for review is not in `hunts`, so `adding` says this one is.
 */
export const useDestinationUse = ({
  name,
  huntName,
  since,
  enabled,
}: {
  name: string;
  huntName: string;
  /** When it opened: an answer older than this one is not shown. */
  since: number;
  enabled: boolean;
}) => {
  const { data, dataUpdatedAt, error, isFetching } = useQuery({
    queryKey: [...QUERY_KEYS.alerts.destinations(), 'use', huntName, name],
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.alerts.destinations, {
        queryParams: { hunt: huntName, search: name },
        signal,
      }),
    enabled,
    refetchOnMount: 'always',
  });
  const answer = dataUpdatedAt >= since ? data : undefined;
  const row = answer?.find((item) => item.name === name);
  return {
    use: answer && {
      hunts: row?.hunts ?? [],
      adding: row?.pending_change === 'add',
    },
    checking: isFetching,
    error,
  };
};
