import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';

/** Names of destinations the hunt neither uses nor has waiting for review. */
export const useAllDestinations = ({
  huntName,
  enabled,
}: {
  huntName: string;
  enabled: boolean;
}) =>
  useQuery({
    // Under the destinations' key, so a write refreshes it with the lists.
    queryKey: [...QUERY_KEYS.alerts.destinations(), 'all', huntName],
    queryFn: async ({ signal }) => {
      const read = (queryParams: { hunt?: string }) =>
        apiClient.getAll(API_CONFIG.alerts.destinations, {
          queryParams,
          signal,
        });
      // Only the hunt's own list names an add that waits for review.
      const [here, all] = await Promise.all([
        read({ hunt: huntName }),
        read({}),
      ]);
      const taken = new Set(here.map((item) => item.name));
      return all
        .filter(
          (item) => !taken.has(item.name) && !item.hunts?.includes(huntName),
        )
        .map((item) => item.name);
    },
    enabled,
  });

/**
 * A stored destination and who uses it, read again for each dialog or form that
 * opens on it. A hunt whose add waits for review is not in `hunts`, so `adding`
 * says this one is.
 */
export const useDestinationUse = ({
  name,
  huntName,
  since,
  enabled,
}: {
  name: string;
  huntName: string;
  /** When it opened: another opening's answer is never shown. */
  since: number;
  enabled: boolean;
}) => {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: [
      ...QUERY_KEYS.alerts.destinations(),
      'use',
      huntName,
      name,
      since,
    ],
    queryFn: async ({ signal }) => {
      const find = async (queryParams: { hunt?: string }) => {
        const found = await apiClient.getAll(API_CONFIG.alerts.destinations, {
          queryParams: { ...queryParams, search: name },
          signal,
        });
        return found.find((item) => item.name === name);
      };
      const [here, stored] = await Promise.all([
        find({ hunt: huntName }),
        find({}),
      ]);
      // The hunt's list also names a deleted one, so only `stored` proves it is there.
      return stored
        ? {
            hunts: stored.hunts ?? [],
            adding: here?.pending_change === 'add',
            enabled: stored.enabled,
            description: stored.description,
          }
        : null;
    },
    enabled,
  });
  return {
    use: data ?? undefined,
    checking: isFetching,
    error: data === null ? new Error(`${name} is no longer stored`) : error,
    refetch,
  };
};
