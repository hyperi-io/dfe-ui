import { withOrgs } from '@/Packs/utils/pack';
import { RbacProtected } from '@/core/components/RbacProtected';
import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import type { PackDetail, PackSummary } from '@/Packs/utils/pack';
import { useQuery } from '@tanstack/react-query';

const PENDING_AGAIN_MS = 10_000;

const allWithOrgs = (packs: PackSummary[]) => packs.map(withOrgs);

export const usePacks = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: QUERY_KEYS.packs.list(),
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.packs.list, { signal }) as Promise<
        PackSummary[]
      >,
    select: allWithOrgs,
    enabled,
  });

export const usePack = (name: string) =>
  useQuery({
    queryKey: QUERY_KEYS.packs.detail(name),
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.packs.detail, {
        pathParams: { name },
        signal,
      }) as Promise<PackDetail>,
    select: withOrgs,
    // A new source's table is made after the write answers.
    refetchInterval: ({ state }) =>
      state.data?.objects?.some(
        ({ kind, applied }) => kind === 'sources' && applied === false,
      )
        ? PENDING_AGAIN_MS
        : false,
  });

/** The engine takes a plan or a change from a platform account alone. */
export const useCanWritePacks = () => {
  const administered = useAdministeredOrg();
  const { isAuthorized } = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.packs_write,
  });
  return {
    canWrite: isAuthorized && !administered,
    why: administered
      ? 'Your account is bound to an organisation, so it can read packs and not change them.'
      : 'Your role can read packs and not change them.',
  };
};
