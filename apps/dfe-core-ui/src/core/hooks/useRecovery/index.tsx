import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { REAUTH_HEADER } from '@/core/hooks/useReauth';
import type { components } from '@repo/dfe-engine-types';
import { useMutation, useQuery } from '@tanstack/react-query';

export type TIssuedRecoveryTokens =
  components['schemas']['IssuedRecoveryTokens'];

/** When the current token set was issued, by whom, and how many are left. */
export const useFetchRecoveryTokens = () =>
  useQuery({
    queryKey: QUERY_KEYS.recovery.tokens(),
    queryFn: () => apiClient.get(API_CONFIG.recovery.tokens),
    // A deployment with no deploy repo refuses every time.
    retry: false,
  });

/** Issue a new set. The answer holds the tokens, so it leaves memory once reset. */
export const useIssueRecoveryTokens = () =>
  useMutation({
    mutationFn: (grant: string) =>
      apiClient.post(API_CONFIG.recovery.tokens, {
        body: { count: 10 },
        headerParams: { [REAUTH_HEADER]: grant },
      }),
    gcTime: 0,
  });

/** Create or reset a local admin from a recovery session, which the engine then ends. */
export const useRecoverAdmin = ({
  onSuccess,
}: {
  onSuccess: (recovered: components['schemas']['RecoverAdminResponse']) => void;
}) =>
  useMutation({
    mutationFn: (body: components['schemas']['RecoverAdminRequest']) =>
      apiClient.post(API_CONFIG.recovery.admin, { body }),
    onSuccess,
    gcTime: 0,
  });
