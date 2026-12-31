import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  sentForReviewTitle,
} from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';
import { Form } from '@/core/components/Form';
import { FormNotification } from '@/core/components/FormNotification';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { GITOPS_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { useCreateGovernancePolicy } from '@/Platform/hooks/governance/useCreateGovernancePolicy';
import { useFetchGovernancePolicies } from '@/Platform/hooks/governance/useFetchGovernancePolicies';
import { IconPlus } from '@repo/dfe-icons';
import { App, Button, ButtonProps, Input, Select } from 'antd';
import { cloneElement, ReactElement, useState } from 'react';
import z from 'zod';

interface CreatePolicyDrawerProps {
  trigger?: ReactElement<ButtonProps>;
}

const createPolicySchema = z.object({
  name: z
    .string()
    .min(1, { message: 'Name is required' })
    .refine((v) => GITOPS_NAME_VALIDATOR.regex.test(v), {
      message: GITOPS_NAME_VALIDATOR.message('Name'),
    }),
  description: z.string().min(1, { message: 'Description is required' }),
  protected: z
    .array(z.string())
    .min(1, { message: 'Protected is required' })
    // On the list, because the field shows no issue of a single entry.
    .refine((items) => items.every((item) => /^[^:]+:[^:]+:.+$/.test(item)), {
      message: 'Write each pattern as class:name:path',
    }),
});

type CreatePolicySchema = z.infer<typeof createPolicySchema>;

export const CreatePolicyDrawer = ({ trigger }: CreatePolicyDrawerProps) => {
  const [open, setOpen] = useState(false);

  const [form] = Form.useForm<CreatePolicySchema>();
  const formValidation = useAntdZodResolver(createPolicySchema);
  const { data: taken, refetch } = useFetchGovernancePolicies();
  // A create under a name already in use replaces that policy.
  const unusedName = {
    validator: async (_: unknown, name: string) => {
      const names = taken ?? (await refetch({ cancelRefetch: false })).data;
      if (!names) {
        throw new Error("The policies there are now couldn't be read");
      }
      if (names.includes(name)) {
        throw new Error(`A policy named ${name} already exists`);
      }
    },
  };

  const { notification } = App.useApp();

  const {
    mutate: createPolicy,
    isPending,
    error,
  } = useCreateGovernancePolicy({
    onSuccess: (response) => {
      const { name } = response;
      setOpen(false);
      form.resetFields();
      if (awaitsReview(response)) {
        announceAwaitingReview(notification, sentForReviewTitle(name), {
          detail: REVIEW_DETAIL.governanceCreate,
          review: response,
        });
        return;
      }
      notification.success({
        title: `Policy ${name} created successfully`,
        placement: 'bottomLeft',
      });
    },
  });

  const handleFinish = (values: CreatePolicySchema) => {
    createPolicy(values);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.governance_write}>
        <RbacProtected.Unrestricted>
          {(trigger &&
            cloneElement(trigger, { onClick: () => setOpen(true) })) || (
            <Button
              type="primary"
              onClick={() => setOpen(true)}
              icon={<IconPlus />}
            >
              Add Policy
            </Button>
          )}
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          {(trigger && cloneElement(trigger, { disabled: true })) || (
            <Button type="primary" disabled icon={<IconPlus />}>
              Add Policy
            </Button>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        destroyOnHidden
        title="Create Policy"
        open={open}
        closable={!isPending}
        onClose={() => setOpen(false)}
      >
        <Form
          disabled={isPending}
          form={form}
          onFinish={handleFinish}
          initialValues={{
            name: '',
            description: '',
            protected: [],
          }}
        >
          <Form.Item
            label="Name"
            name="name"
            rules={[formValidation, unusedName]}
          >
            <Input />
          </Form.Item>
          <Form.Item label="Description" name="description">
            <Input.TextArea />
          </Form.Item>
          <Form.Item
            label="Protected"
            name="protected"
            rules={[formValidation]}
          >
            <Select
              mode="tags"
              open={false}
              suffixIcon={null}
              placeholder="helmvars:receiver-default:config.kafka.*"
            />
          </Form.Item>

          {error && <FormNotification text={error.message} type="error" />}
          <Form.Item className="flex justify-end">
            <Button type="primary" htmlType="submit" loading={isPending}>
              Create Policy
            </Button>
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
};
