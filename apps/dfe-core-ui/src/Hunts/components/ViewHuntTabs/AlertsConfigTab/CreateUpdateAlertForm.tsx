import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Form } from '@/core/components/Form';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { DESTINATION_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { Button, Input, Switch } from 'antd';
import z from 'zod';

const fields = {
  name: z
    .string()
    .min(1, { message: 'Name is required' })
    .refine((v) => DESTINATION_NAME_VALIDATOR.regex.test(v), {
      message: DESTINATION_NAME_VALIDATOR.message('Name'),
    }),
  url: z.string().min(1, { message: 'URL is required' }),
  description: z.string().default(''),
  enabled: z.boolean().default(true),
};
const createSchema = z.object(fields);
// A stored URL is never read back, so a blank one keeps it.
const editSchema = z.object({ ...fields, url: z.string() });

export type EditAlertCardFormData = z.infer<typeof createSchema>;

const NEW_DESTINATION: EditAlertCardFormData = {
  name: '',
  url: '',
  description: '',
  enabled: true,
};

export const CreateUpdateAlertForm = ({
  onFinish,
  initialValues,
  isPending,
  error,
  buttonLabel = 'Save',
}: {
  onFinish: (values: EditAlertCardFormData) => void;
  /** A stored destination being changed. */
  initialValues?: EditAlertCardFormData;
  isPending?: boolean;
  error?: Error | null;
  buttonLabel?: string;
}) => {
  const [form] = Form.useForm<EditAlertCardFormData>();
  const editing = initialValues !== undefined;
  const formValidation = useAntdZodResolver<EditAlertCardFormData>(
    editing ? editSchema : createSchema,
  );

  return (
    <Form
      name={editing ? `alert-${initialValues.name}` : 'alert-new'}
      layout="vertical"
      form={form}
      onFinish={onFinish}
      initialValues={initialValues ?? NEW_DESTINATION}
    >
      <Form.Item
        label="Name"
        name="name"
        rules={[formValidation]}
        extra={editing ? undefined : 'Every hunt shares these names.'}
      >
        <Input disabled={editing} />
      </Form.Item>
      <Form.Item
        label="URL"
        name="url"
        rules={[formValidation]}
        extra={
          <>
            An Apprise URL, such as{' '}
            <span className="break-all">
              slack://tokenA/tokenB/tokenC/#channel
            </span>
            . It holds the secret, so it is never shown again.
          </>
        }
      >
        <Input.Password
          autoComplete="new-password"
          placeholder={
            editing ? 'URL stored - leave blank to keep it' : undefined
          }
        />
      </Form.Item>
      <Form.Item
        label="Description"
        name="description"
        rules={[formValidation]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        label="Enabled"
        name="enabled"
        rules={[formValidation]}
        valuePropName="checked"
      >
        <Switch />
      </Form.Item>
      <ApiErrorNotification error={error} />
      <Form.Item className="flex justify-end">
        <Button
          loading={isPending}
          disabled={isPending}
          htmlType="submit"
          type="primary"
        >
          {buttonLabel}
        </Button>
      </Form.Item>
    </Form>
  );
};
