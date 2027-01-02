import {
  CreateUpdateRuleForm,
  CreateUpdateRuleFormData,
  DEFAULT_ESTIMATE_COST,
} from '@/core/components/CreateUpdateRuleForm';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { TRuleDetail } from '@/Rules/hooks/useFetchRuleDetail/types';
import { useUpdateRule } from '@/Rules/hooks/useUpdateRule';
import { TRuleUpdateResponse } from '@/Rules/hooks/useUpdateRule/types';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

interface UpdateRuleFormProps {
  rule: TRuleDetail;
  /** Called with true as a save starts and false once it ends. */
  onSavingChange?: (saving: boolean) => void;
  onSuccess?: (response: TRuleUpdateResponse) => void;
}

export const UpdateRuleForm = ({
  rule,
  onSavingChange,
  onSuccess,
}: UpdateRuleFormProps) => {
  const queryClient = useQueryClient();
  // The form, the request and the changed check all stand on the rule as opened.
  const [opened] = useState(rule);

  const { componentHeight } = useSetComponentHeight({
    offset: 125,
  });

  const {
    mutate: updateRule,
    isPending: isUpdatingRule,
    error: updateRuleError,
    reset: resetUpdateRule,
  } = useUpdateRule({
    onSuccess: (response) => {
      onSavingChange?.(false);
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.rules.rule({ name: rule.name }),
      });
      onSuccess?.(response);
    },
    onError: () => onSavingChange?.(false),
    name: opened.name,
    openedOn: opened,
  });

  const handleUpdateRule = ({
    user_sql,
    ...values
  }: CreateUpdateRuleFormData) => {
    onSavingChange?.(true);
    updateRule({
      ...values,
      // With its SQL unedited, a rule the builder wrote keeps its condition
      ...(opened.condition && user_sql === opened.original_sql
        ? { condition: opened.condition }
        : { user_sql }),
      estimate_cost: values.estimate_cost ?? DEFAULT_ESTIMATE_COST,
      cost_window_minutes: values.cost_window_minutes
        ? Number(values.cost_window_minutes)
        : 0,
    });
  };

  return (
    <CustomScrollbar className="flex flex-col gap-4" height={componentHeight}>
      <CreateUpdateRuleForm
        key={opened.name ?? 'empty'}
        disabledFields={{
          name: true,
        }}
        initialValues={{
          ...opened,
          user_sql: opened.original_sql,
          severity: opened.severity as 'low' | 'medium' | 'high' | 'critical',
          cel_filter: opened.cel_filter ?? undefined,
          hunt_name: opened.hunt_name ?? undefined,
          source: opened.source ?? undefined,
        }}
        onFinish={handleUpdateRule}
        onValuesChange={resetUpdateRule}
        isPending={isUpdatingRule}
        error={updateRuleError}
        buttonLabel="Update Rule"
      />
    </CustomScrollbar>
  );
};
