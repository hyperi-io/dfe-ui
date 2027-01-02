import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { assertRuleUnchanged } from '@/core/utils/assertRuleUnchanged';
import { fetchRuleDetail } from '@/Rules/hooks/useFetchRuleDetail/api';
import type { TRuleDetail } from '@/Rules/hooks/useFetchRuleDetail/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateRule } from './api';
import { TRuleUpdateRequest, TRuleUpdateResponse } from './types';

export const useUpdateRule = ({
  onSuccess,
  onError,
  name,
  openedOn,
}: {
  onSuccess?: (data: TRuleUpdateResponse) => void;
  onError?: (error: Error) => void;
  name: string;
  /** The rule as the edit opened it, compared with a fresh read before the write. */
  openedOn?: TRuleDetail;
}) => {
  const queryClient = useQueryClient();
  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: async (rule: TRuleUpdateRequest) => {
      if (openedOn) {
        const latest = await queryClient.fetchQuery({
          queryKey: QUERY_KEYS.rules.rule({ name }),
          queryFn: () => fetchRuleDetail({ pathParams: { name } }),
          staleTime: 0,
        });
        assertRuleUnchanged(openedOn, latest);
      }
      return updateRule({
        body: rule,
        pathParams: { name },
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rules.default(),
      });
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rules.rule({ name }),
      });
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return {
    data,
    mutate,
    isPending,
    error,
    reset,
  };
};
