import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { fetchHuntDetail } from '@/Hunts/hooks/useFetchHuntDetail/api';
import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import type { QueryClient } from '@tanstack/react-query';
import isEqual from 'lodash/isEqual';

export class HuntChangedError extends Error {
  constructor() {
    super(
      'The hunt changed since you opened it, so nothing was saved. What you entered is still here: close this and open it again to work from the latest.',
    );
  }
}

/** The stored configuration a write replaces, without the runner's stop and what each read works out. */
const replaceable = ({
  auto_disabled_at: _at,
  auto_disabled_reason: _reason,
  customer_tenant_ids: _tenants,
  missing_rules: _missing,
  missed_rules: _missed,
  error: _error,
  rules,
  ...config
}: THuntDetailResponse) => ({
  ...config,
  rules: rules?.map(
    ({
      display_name: _title,
      severity: _severity,
      description: _description,
      held: _held,
      over: _over,
      fault: _fault,
      ...rule
    }) => rule,
  ),
});

/** Reads the hunt again and refuses when its configuration no longer matches what was opened. */
export const assertHuntUnchanged = async (
  queryClient: QueryClient,
  opened: THuntDetailResponse,
) => {
  const { name } = opened;
  const latest = await queryClient.fetchQuery({
    queryKey: QUERY_KEYS.hunts.hunt({ name }),
    queryFn: () => fetchHuntDetail({ pathParams: { name } }),
    staleTime: 0,
  });
  if (!isEqual(replaceable(opened), replaceable(latest))) {
    throw new HuntChangedError();
  }
};
