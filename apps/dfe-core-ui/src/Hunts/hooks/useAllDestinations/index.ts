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
