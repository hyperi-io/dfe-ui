import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { fetchRuleExecutions } from './api';

/**
 * useFetchRuleExecutions
 * @param name - The name of the rule to fetch.
 * @returns The rule detail.
 */
export const useFetchRuleExecutions = ({ name }: { name: string | null }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: QUERY_KEYS.rulesV2.executions({ name }),
    queryFn: ({ signal }) =>
      fetchRuleExecutions({
        pathParams: { name: name ?? '' },
        signal,
      }),
    enabled: !!name,
  });

  return {
    data,
    isLoading,
    error,
  };
};
