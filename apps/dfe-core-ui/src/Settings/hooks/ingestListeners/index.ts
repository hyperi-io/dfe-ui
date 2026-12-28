import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { REAUTH_HEADER } from '@/core/hooks/useReauth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  TChangedListener,
  TIngestListenerName,
  TListenerChange,
} from './types';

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

/** Reads the list again, and resolves once it has been read. */
export const useRefreshIngestListeners = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ingest.listeners() });
};

/** Closes or opens a listener. */
export const useChangeIngestListener = ({
  listener,
  change,
  reauth,
  onSuccess,
}: {
  listener: TIngestListenerName;
  change: TListenerChange;
  reauth: () => string | undefined;
  onSuccess?: (changed: TChangedListener) => void;
}) => {
  const refresh = useRefreshIngestListeners();
  return useMutation({
    mutationKey:
      change === 'open'
        ? QUERY_KEYS.ingest.listenerOpen()
        : QUERY_KEYS.ingest.listenerClose(),
    mutationFn: () =>
      apiClient.post(
        change === 'open'
          ? API_CONFIG.ingest.listenerOpen
          : API_CONFIG.ingest.listenerClose,
        {
          pathParams: { listener },
          headerParams: { [REAUTH_HEADER]: reauth() },
        },
      ),
    onSuccess: (changed) => onSuccess?.(changed),
    // A refusal means the list on screen may be out of date too.
    onSettled: () => {
      void refresh();
    },
  });
};
