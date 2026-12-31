import { awaitsReview } from '@/core/components/AwaitingReview';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { removeFromPagedLists } from '@/core/config/api/pagination';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteRule } from './api';
import { TRuleDeleteResponse } from './types';

export const useDeleteRule = ({
  onSuccess,
  onError,
}: {
  onSuccess?: (response: TRuleDeleteResponse) => void;
  onError?: (error: Error) => void;
}) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, error, reset } = useMutation({
    mutationFn: (name: string) => deleteRule({ pathParams: { name } }),
    onSuccess: (response, name) => {
      // A held delete leaves the rule in place until the review is merged.
      if (!awaitsReview(response)) {
        removeFromPagedLists(queryClient, QUERY_KEYS.rulesV2.default(), name);
      }
      onSuccess?.(response);
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rulesV2.default(),
      });
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rulesV2.rule(),
      });
    },
    onError: (error) => {
      onError?.(error);
    },
  });
  return { mutate, isPending, error, reset };
};
