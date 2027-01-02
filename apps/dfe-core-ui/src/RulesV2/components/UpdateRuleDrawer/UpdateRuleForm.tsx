import { CreateUpdateRuleForm } from '@/core/components/CreateUpdateRuleFormV2';
import { CreateUpdateRuleFormData } from '@/core/components/CreateUpdateRuleFormV2/schema';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { useUpdateRule } from '@/RulesV2/hooks/useUpdateRule';
import { TRuleUpdateResponse } from '@/RulesV2/hooks/useUpdateRule/types';
import { fromApiRootMatch, toApiRootMatch } from '@/RulesV2/utils/ruleMatch';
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
        queryKey: QUERY_KEYS.rulesV2.rule({ name: rule.name }),
      });
      onSuccess?.(response);
    },
    onError: () => onSavingChange?.(false),
    name: opened.name,
    openedOn: opened,
  });

  const handleUpdateRule = (values: CreateUpdateRuleFormData) => {
    // Remove the name from the values to avoid updating the rule name
    const { name: _name, ...updateValues } = values;
    onSavingChange?.(true);
    updateRule({
      ...updateValues,
      // The stored type describes the stored text, and edited SQL is written by hand.
      source_type:
        updateValues.user_sql && updateValues.user_sql === opened.original_sql
          ? (opened.source_type ?? 'raw')
          : 'raw',
      match: updateValues.match
        ? toApiRootMatch(updateValues.match, opened.match)
        : updateValues.match,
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
          severity: opened.severity as 'low' | 'medium' | 'high' | 'critical',
          cel_filter: opened.cel_filter ?? undefined,
          // A rule written as SQL keeps its text in original_sql, and a bare WHERE opens in the SQL editor.
          user_sql:
            opened.original_sql ||
            (opened.match || opened.cel_filter
              ? undefined
              : opened.where_clause) ||
            undefined,
          source_type: opened.source_type ?? 'raw',
          match: opened.match ? fromApiRootMatch(opened.match) : opened.match,
        }}
        storedMatch={opened.match}
        onFinish={handleUpdateRule}
        onValuesChange={resetUpdateRule}
        isPending={isUpdatingRule}
        error={updateRuleError}
        buttonLabel="Update Rule"
      />
    </CustomScrollbar>
  );
};
