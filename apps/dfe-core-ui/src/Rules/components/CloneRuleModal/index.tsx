import { awaitsReview } from '@/core/components/AwaitingReview';
import { Form } from '@/core/components/Form';

import { DEFAULT_ESTIMATE_COST } from '@/core/components/CreateUpdateRuleForm/defaults';
import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { announceRuleAwaitingReview } from '@/core/components/RuleReviewNotice';
import { useCreateRule } from '@/core/hooks/useCreateRule';
import { TRuleCreateResponse } from '@/core/hooks/useCreateRule/types';
import { RuleSaveSummary } from '@/core/components/RuleSaveNotice';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { RULE_HUNT_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { TRuleDetail } from '@/Rules/hooks/useFetchRuleDetail/types';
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
        rule: data.rule,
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
      source_type: 'raw',
      // A rule the builder wrote keeps its condition, so the copy reopens in it
      ...(rule.condition
        ? { condition: rule.condition }
        : { user_sql: rule.original_sql }),
      severity: rule.severity,
      cel_filter: rule.cel_filter,
      hunt_name: rule.hunt_name,
      source: rule.source,
      estimate_cost: DEFAULT_ESTIMATE_COST,
      cost_window_minutes: 0,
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
