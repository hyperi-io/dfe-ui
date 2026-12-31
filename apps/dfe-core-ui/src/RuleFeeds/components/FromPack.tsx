import { RbacProtected } from '@/core/components/RbacProtected';
import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { components } from '@repo/dfe-engine-types';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';

/** The pack a feed or a group came from, linked to it for who may read packs. */
export const FromPack = ({ pack }: { pack: string }) => {
  const { isAuthorized } = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.packs_read,
  });
  const packs = useQuery({
    queryKey: QUERY_KEYS.packs.list(),
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.packs.list, { signal }) as Promise<
        components['schemas']['PackSummary'][]
      >,
    enabled: isAuthorized,
  });
  const words = `From ${packs.data?.find(({ name }) => name === pack)?.title || pack}`;

  return (
    <div>
      {isAuthorized ? (
        <Link
          className="dark:text-link"
          href={`/packs?${new URLSearchParams({ pack })}`}
        >
          {words}
        </Link>
      ) : (
        words
      )}
    </div>
  );
};
