import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { sourceVersion } from '@/Sources/hooks/useFetchSourceDetail/api';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { QueryClient } from '@tanstack/react-query';
import isEqual from 'lodash/isEqual';

export class SourceChangedError extends Error {
  constructor() {
    super(
      'The source changed since you opened it, so nothing was saved. What you entered is still here: close this and open it again to work from the latest.',
    );
  }
}

/** What a write would replace, leaving out the build and deploy records. */
const replaceable = (detail: TSourceVersionDetail) => {
  const { current, display_name, description, state, enabled } = detail;
  const {
    source_build: _build,
    source_deployment: _deployment,
    ...version
  } = detail.version;
  return { current, display_name, description, state, enabled, version };
};

/** Reads the source again and refuses when it no longer matches what was opened. */
export const assertSourceUnchanged = async (
  queryClient: QueryClient,
  opened: TSourceVersionDetail,
) => {
  const name = opened.source;
  const version = opened.selected;
  const latest = await queryClient.fetchQuery({
    queryKey: QUERY_KEYS.sources.source({ name, version }),
    queryFn: () => sourceVersion({ pathParams: { name, version } }),
    staleTime: 0,
  });
  if (!isEqual(replaceable(opened), replaceable(latest))) {
    throw new SourceChangedError();
  }
};
