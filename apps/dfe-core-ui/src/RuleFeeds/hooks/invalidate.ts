import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { QueryClient } from '@tanstack/react-query';

/** A write moves what the groups, decisions and items say. */
export const invalidateRuleFeeds = (queryClient: QueryClient) =>
  Promise.all(
    [
      QUERY_KEYS.ruleFeeds.feeds(),
      QUERY_KEYS.ruleFeeds.groups(),
      QUERY_KEYS.ruleFeeds.decisions(),
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
