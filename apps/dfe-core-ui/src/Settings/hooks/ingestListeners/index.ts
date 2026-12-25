import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { REAUTH_HEADER } from '@/core/hooks/useReauth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TIngestListenerName } from './types';

/** The receiver listeners that take a bearer token, and which of them require one. */
export const useFetchIngestListeners = ({
  queryEnabled,
}: {
  queryEnabled: boolean;
}) =>
  useQuery({
    queryKey: QUERY_KEYS.ingest.listeners(),
    queryFn: () => apiClient.get(API_CONFIG.ingest.listeners, {}),
    enabled: queryEnabled,
    retry: false,
  });

/** Opens a closed listener, or with `dryRun` asks the engine whether it would. */
export const useOpenIngestListener = ({
  listener,
  dryRun,
  reauth,
  onSuccess,
}: {
  listener: TIngestListenerName;
  dryRun: boolean;
  reauth: () => string | undefined;
  onSuccess?: (appsSyncError: string | null | undefined) => void;
}) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: QUERY_KEYS.ingest.listenerOpen(),
    mutationFn: () =>
      apiClient.post(API_CONFIG.ingest.listenerOpen, {
        pathParams: { listener },
        queryParams: { dry_run: dryRun },
        headerParams: { [REAUTH_HEADER]: reauth() },
      }),
    onSuccess: (opened) => onSuccess?.(opened.apps_sync_error),
    // A refusal means the list on screen is out of date, so it is read again.
    onSettled: (_data, error) => {
      if (error || !dryRun) {
        void queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.ingest.listeners(),
        });
      }
    },
  });
};
