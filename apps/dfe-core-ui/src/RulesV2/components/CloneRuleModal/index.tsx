import { awaitsReview } from '@/core/components/AwaitingReview';
import { Form } from '@/core/components/Form';

import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { announceRuleAwaitingReview } from '@/core/components/RuleReviewNotice';
import { useCreateRule } from '@/core/hooks/useCreateRuleV2';
import {
  TRuleCreateRequest,
  TRuleCreateResponse,
} from '@/core/hooks/useCreateRuleV2/types';
import { RuleSaveSummary } from '@/RulesV2/components/RuleSaveNotice';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { RULE_HUNT_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { IconCopy } from '@repo/dfe-icons';
import { App, Button, ButtonProps, Input } from 'antd';
import { cloneElement, useState } from 'react';
import z from 'zod';

const formSchema = z.object({
  name: z
    .string()
    .min(1, { message: 'Name is required' })
    .refine((v) => RULE_HUNT_NAME_VALIDATOR.regex.test(v), {
      message: RULE_HUNT_NAME_VALIDATOR.message('Name'),
    }),
});

type FormData = z.infer<typeof formSchema>;

/** The source rule's one detection, in the field a create takes it in. */
const detectionOf = (
  rule: TRuleDetail,
): Pick<
  TRuleCreateRequest,
  'match' | 'cel_filter' | 'user_sql' | 'where_clause' | 'source_type'
> => {
  if (rule.match) return { match: rule.match, source_type: 'raw' };
  if (rule.cel_filter)
    return { cel_filter: rule.cel_filter, source_type: 'raw' };
  if (rule.original_sql) {
    return {
      user_sql: rule.original_sql,
      source_type: rule.source_type ?? 'raw',
    };
  }
  return { where_clause: rule.where_clause, source_type: 'raw' };
};

interface CloneRuleModalProps {
  rule: TRuleDetail;
  onSuccess?: (data: TRuleCreateResponse) => void;
  onError?: (error: Error) => void;
  trigger?: React.ReactElement<ButtonProps>;
}
export const CloneRuleModal = ({
  rule,
  onSuccess: onSuccessProp,
  onError,
  trigger,
}: CloneRuleModalProps) => {
  const [form] = Form.useForm<FormData>();
  const formValidation = useAntdZodResolver<FormData>(formSchema);
  const [open, setOpen] = useState(false);

  const { notification } = App.useApp();

  const onSuccess = (data: TRuleCreateResponse) => {
    setOpen(false);
    // A held copy is not on main, so the caller has nothing to move to.
    if (awaitsReview(data)) {
      announceRuleAwaitingReview(notification, 'create', {
        // The copy keeps the original's display name.
        rule: { name: data.rule.name },
        review: data,
        children: <RuleSaveSummary response={data} />,
      });
      return;
    }
    onSuccessProp?.(data);
  };

  const {
    mutate: createRuleMutation,
    isPending,
    error,
    reset,
  } = useCreateRule({
    onSuccess,
    onError,
  });
  const handleCloneRule = (values: FormData) => {
    createRuleMutation({
      ...detectionOf(rule),
      severity: rule.severity as 'low' | 'medium' | 'high' | 'critical',
      display_name: rule.display_name || undefined,
      description: rule.description || undefined,
      name: values.name,
    });
  };

  const handleOpen = () => {
    reset();
    setOpen(true);
  };

  const copyName = RULE_HUNT_NAME_VALIDATOR.copyName(rule.name);

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.rule_write}>
        <RbacProtected.Unrestricted>
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                handleOpen();
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <Button
              type="default"
              shape="circle"
              size="small"
              aria-label={`Clone ${rule.display_name ?? rule.name}`}
              icon={<IconCopy />}
              onClick={handleOpen}
            />
          )}
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          className="justify-start opacity-100"
          tooltip={{ show: true, placement: 'left' }}
        >
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              disabled: true,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                handleOpen();
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <span className="bg-white rounded-full">
              <Button
                type="default"
                shape="circle"
                disabled
                size="small"
                aria-label={`Clone ${rule.display_name ?? rule.name}`}
                icon={<IconCopy />}
                onClick={handleOpen}
              />
            </span>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title={`Clone ${rule.display_name ?? rule.name}`}
        open={open}
        onCancel={() => setOpen(false)}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={form}
          disabled={isPending}
          clearOnDestroy
          onFinish={handleCloneRule}
          initialValues={{ name: copyName }}
        >
          <Form.Item
            name="name"
            label="Name"
            rules={[formValidation]}
            className="w-full mb-2"
          >
            <Input placeholder={copyName} />
          </Form.Item>

          {error && <ApiErrorNotification error={error} />}
          <div className="flex justify-end gap-x-2">
            <Button
              loading={isPending}
              disabled={isPending}
              type="default"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              loading={isPending}
              disabled={isPending}
              htmlType="submit"
              type="primary"
            >
              Clone
            </Button>
          </div>
        </Form>
      </Modal>
    </>
  );
};
