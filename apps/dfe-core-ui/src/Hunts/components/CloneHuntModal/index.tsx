import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  sentForReviewTitle,
} from '@/core/components/AwaitingReview';
import { Form } from '@/core/components/Form';

import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { RULE_HUNT_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { useCreateHunt } from '@/Hunts/hooks/useCreateHunt';
import { THuntCreateResponse } from '@/Hunts/hooks/useCreateHunt/types';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { ruleTitle } from '@/Hunts/utils/ruleTitle';
import { IconCopy } from '@repo/dfe-icons';
import { Alert, App, Button, ButtonProps, Input } from 'antd';
import { cloneElement, useState } from 'react';
import z from 'zod';

const formSchema = z.object({
  name: z
    .string({ message: 'Name is required' })
    .min(1, { message: 'Name is required' })
    .refine((v) => RULE_HUNT_NAME_VALIDATOR.regex.test(v), {
      message: RULE_HUNT_NAME_VALIDATOR.message('Name'),
    }),
  display_name: z.string().optional().nullable(),
});

type FormData = z.infer<typeof formSchema>;

interface CloneHuntModalProps {
  hunt: THuntDetailResponse;
  onSuccess?: (data: THuntCreateResponse) => void;
  onError?: (error: Error) => void;
  trigger?: React.ReactElement<ButtonProps>;
}
export const CloneHuntModal = ({
  hunt,
  onSuccess: onSuccessProp,
  onError,
  trigger,
}: CloneHuntModalProps) => {
  const [form] = Form.useForm<FormData>();
  const formValidation = useAntdZodResolver<FormData>(formSchema);
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();

  const onSuccess = (data: THuntCreateResponse) => {
    setOpen(false);
    // A held copy is not on main, so the caller has nothing to open.
    if (awaitsReview(data)) {
      announceAwaitingReview(
        notification,
        sentForReviewTitle(data.display_name || data.name),
        { detail: REVIEW_DETAIL.huntCreate, review: data },
      );
      return;
    }
    onSuccessProp?.(data);
  };

  const {
    mutate: createHuntMutation,
    isPending,
    error,
    reset,
  } = useCreateHunt({
    onSuccess,
    onError,
  });
  const handleCloneHunt = (values: FormData) => {
    createHuntMutation({
      cron: hunt.cron,
      log_buffer: hunt.log_buffer,
      global_target_table_name: hunt.global_target_table_name,
      global_source_table_name: hunt.global_source_table_name,
      checkpoint_timestamp_field: hunt.checkpoint_timestamp_field,
      scheduling_mode: hunt.scheduling_mode,
      min_interval_seconds: hunt.min_interval_seconds,
      explain_queries: hunt.explain_queries,
      customers: hunt.customers ?? [],
      rules: hunt?.rules?.map((rule) => rule.rule_name) ?? [],
      enabled: hunt.enabled,
      ...values,
    });
  };

  // The create endpoint takes rule names alone.
  const overridden = (hunt.rules ?? [])
    .filter(
      (rule) =>
        rule.source ||
        rule.target_table_name ||
        rule.initial_checkpoint_lookback_minutes != null,
    )
    .map(ruleTitle);

  const handleOpen = () => {
    reset();
    setOpen(true);
  };

  const copyName = RULE_HUNT_NAME_VALIDATOR.copyName(hunt.name);

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.hunt_write}>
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
              aria-label={`Clone ${hunt.display_name ?? hunt.name}`}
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
                aria-label={`Clone ${hunt.display_name ?? hunt.name}`}
                icon={<IconCopy />}
                onClick={handleOpen}
              />
            </span>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title={`Clone ${hunt.display_name ?? hunt.name}`}
        open={open}
        onCancel={() => setOpen(false)}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={null}
        destroyOnHidden
      >
        {overridden.length > 0 && (
          <Alert
            type="warning"
            showIcon
            title={`The copy runs these rules without their own source, target or lookback settings: ${overridden.join(', ')}.`}
          />
        )}
        <Form
          form={form}
          disabled={isPending}
          clearOnDestroy
          onFinish={handleCloneHunt}
          initialValues={{
            name: copyName,
            display_name: `Copy: ${hunt.display_name ?? hunt.name}`,
            cron: hunt.cron,
            log_buffer: hunt.log_buffer,
            global_target_table_name: hunt.global_target_table_name,
            global_source_table_name: hunt.global_source_table_name,
            customers: hunt.customers,
            rules: hunt?.rules?.map((rule) => rule.rule_name) ?? [],
          }}
        >
          <Form.Item
            name="name"
            label="Name"
            rules={[formValidation]}
            className="w-full mb-2"
          >
            <Input placeholder={copyName} />
          </Form.Item>
          <Form.Item
            name="display_name"
            label="Display Name"
            rules={[formValidation]}
            className="w-full mb-2"
          >
            <Input placeholder={`Copy: ${hunt.display_name ?? hunt.name}`} />
          </Form.Item>

          {error && <FormNotification text={error.message} type="error" />}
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
