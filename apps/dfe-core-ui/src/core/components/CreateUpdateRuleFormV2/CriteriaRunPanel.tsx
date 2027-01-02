import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Form } from '@/core/components/Form';
import { OnDemandRunResult } from '@/core/components/OnDemandRunResult';
import { RbacProtected } from '@/core/components/RbacProtected';
import { RULE_RUN_ACTIONS } from '@/core/components/RbacProtected/hooks/rbac.constants';
import { SourceSelect } from '@/core/components/SourceSelect';
import { apiClient } from '@/core/config/api';
import {
  DfeClientOperationFor,
  DfeClientRequestBody,
  DfeClientSuccessResponseBody,
} from '@/core/config/api/client.types';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { useApiFieldErrors } from '@/core/hooks/useApiFieldErrors';
import { toApiRootMatch, TRuleCondition } from '@/core/utils/ruleMatch';
import { IconPlayerPlay } from '@repo/dfe-icons';
import { useMutation } from '@tanstack/react-query';
import { Button, FormInstance, Spin } from 'antd';
import { ReactNode, useState } from 'react';
import { CreateUpdateRuleFormData } from './schema';

const runPath = API_CONFIG.rulesV2.run;

type RunRequest = DfeClientRequestBody<
  DfeClientOperationFor<typeof runPath, 'post'>
>;

type RunResponse = DfeClientSuccessResponseBody<
  DfeClientOperationFor<typeof runPath, 'post'>
>;

type RunRule = RunRequest['rule'];

export type MatchCriteriaField = 'match' | 'cel_filter' | 'user_sql';

const detectionFor = (
  field: MatchCriteriaField,
  values: CreateUpdateRuleFormData,
  storedMatch?: TRuleCondition | null,
): RunRule => {
  if (field === 'match' && values.match) {
    return { match: toApiRootMatch(values.match, storedMatch) };
  }
  if (field === 'cel_filter' && values.cel_filter) {
    return { cel_filter: values.cel_filter };
  }
  if (field === 'user_sql' && values.user_sql) {
    return { user_sql: values.user_sql };
  }
  return {};
};

const requestFor = (
  source: string,
  field: MatchCriteriaField,
  values: CreateUpdateRuleFormData,
  storedMatch?: TRuleCondition | null,
): RunRequest => ({
  source,
  rule: {
    source_type: values.source_type ?? 'raw',
    ...detectionFor(field, values, storedMatch),
  },
});

export const CriteriaRunPanel = ({
  field,
  storedMatch,
  criteriaReady,
  onValidateCriteria,
  onRun,
  children,
}: {
  field: MatchCriteriaField;
  /** The saved match, whose unedited values run as they are stored. */
  storedMatch?: TRuleCondition | null;
  criteriaReady: boolean;
  /** Checks the match criteria only, leaving the rest of the form alone. */
  onValidateCriteria: () => void;
  /** Drops the criteria errors Test showed. */
  onRun: () => void;
  children: (slots: {
    actions: ReactNode;
    results: ReactNode;
    open: boolean;
  }) => ReactNode;
}) => {
  const form = Form.useFormInstance<CreateUpdateRuleFormData>();
  const [source, setSource] = useState<string>();
  const [open, setOpen] = useState(false);
  // A run writes nothing, so no cached rule query goes stale.
  const { data, mutate, isPending, error, variables } = useMutation({
    mutationFn: (body: RunRequest) => apiClient.post(runPath, { body }),
  });

  useApiFieldErrors({ error, form });
  const criteria = Form.useWatch(field, form);
  const sourceType = Form.useWatch('source_type', form);

  const test = () => {
    onValidateCriteria();
    setOpen(true);
  };

  const run = () => {
    if (!criteriaReady || !source) return;
    // Only the criteria's own errors go, so Name and the rest keep theirs.
    (form as FormInstance).setFields(
      form
        .getFieldsError()
        .filter(({ name }) => name[0] === field)
        .map(({ name }) => ({ name, errors: [] })),
    );
    onRun();
    mutate(requestFor(source, field, form.getFieldsValue(), storedMatch));
  };

  // An answer is shown only while the form still asks what it answered.
  const asked =
    !!variables &&
    !!source &&
    JSON.stringify(variables) ===
      JSON.stringify(
        requestFor(
          source,
          field,
          {
            source_type: sourceType,
            [field]: criteria,
          } as CreateUpdateRuleFormData,
          storedMatch,
        ),
      );
  const response = asked ? (data as RunResponse | undefined) : undefined;

  return children({
    open,
    actions: (
      <RbacProtected action={RULE_RUN_ACTIONS} requireAll>
        <RbacProtected.Unrestricted>
          <Button htmlType="button" icon={<IconPlayerPlay />} onClick={test}>
            Test
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          className="opacity-100"
          tooltip={{ show: true, placement: 'top' }}
        >
          <Button htmlType="button" icon={<IconPlayerPlay />} disabled>
            Test
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>
    ),
    results: (
      <div className="flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor="rule-run-source" className="text-xs font-medium">
              Source
            </label>
            <SourceSelect
              id="rule-run-source"
              aria-label="Source"
              disabled={!criteriaReady}
              value={source}
              onChange={(next: string) => setSource(next)}
            />
          </div>
          <Button
            htmlType="button"
            type="default"
            icon={<IconPlayerPlay />}
            loading={isPending}
            disabled={!criteriaReady || !source}
            onClick={run}
          >
            Run
          </Button>
        </div>
        {isPending && (
          <div className="flex items-center">
            <Spin /> <span className="sr-only">Running</span>
          </div>
        )}
        {asked && error && <ApiErrorNotification error={error} />}
        {response && <OnDemandRunResult data={response} />}
      </div>
    ),
  });
};
