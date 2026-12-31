import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Form } from '@/core/components/Form';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { DESTINATION_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { Button, Input, Switch } from 'antd';
import { useEffect } from 'react';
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
const editSchema = z.object({ ...fields, url: z.string().default('') });

export type EditAlertCardFormData = z.infer<typeof createSchema>;

const NEW_DESTINATION: EditAlertCardFormData = {
  name: '',
  url: '',
  description: '',
  enabled: true,
};

const APPRISE_SERVICES = 'https://appriseit.com/services/';

const EXAMPLES = [
  ['Slack', 'slack://tokenA/tokenB/tokenC/#channel'],
  ['Email', 'mailto://user:password@example.com'],
  ['Webhook', 'jsons://hooks.example.com/alerts'],
] as const;

/** What the engine's refusals of a URL mean, by the problem's code. */
const URL_REFUSALS: Record<string, string> = {
  unsupported_url_scheme:
    "That address doesn't start with a supported service. Check it against the examples or the full list.",
  host_blocked:
    'That address points at the server itself or a cloud metadata service, which is not allowed.',
};

export const CreateUpdateAlertForm = ({
  onFinish,
  onCancel,
  onTyped,
  initialValues,
  isPending,
  blocked,
  error,
  buttonLabel = 'Save',
}: {
  onFinish: (values: EditAlertCardFormData) => void;
  onCancel: () => void;
  /** Something was typed, so leaving now would lose it. */
  onTyped?: () => void;
  /** A stored destination being changed. */
  initialValues?: EditAlertCardFormData;
  isPending?: boolean;
  /** Nothing may be saved as things stand. */
  blocked?: boolean;
  error?: Error | null;
  buttonLabel?: string;
}) => {
  const [form] = Form.useForm<EditAlertCardFormData>();
  const editing = initialValues !== undefined;
  const formValidation = useAntdZodResolver<EditAlertCardFormData>(
    editing ? editSchema : createSchema,
  );
  const code = getApiErrorResponseBody(error)?.code;
  const urlRefusal = code ? URL_REFUSALS[code] : undefined;

  useEffect(() => {
    if (urlRefusal) {
      form.setFields([{ name: 'url', errors: [urlRefusal] }]);
    }
  }, [form, error, urlRefusal]);

  return (
    <Form
      name={editing ? `alert-edit-${initialValues.name}` : 'alert-new'}
      layout="vertical"
      form={form}
      onFinish={onFinish}
      onValuesChange={onTyped}
      initialValues={initialValues ?? NEW_DESTINATION}
      disabled={isPending}
    >
      <Form.Item
        label="Name"
        name="name"
        rules={[formValidation]}
        extra={editing ? undefined : 'Hunts link to it by this name.'}
      >
        {/* An explicit false would beat the form's own lock. */}
        <Input disabled={editing || undefined} />
      </Form.Item>
      <Form.Item
        label="URL"
        name="url"
        rules={[formValidation]}
        extra={
          <>
            <p className="m-0">
              {editing
                ? 'Leave empty to keep the stored URL.'
                : 'It holds the secret, so it is never shown again.'}{' '}
              Examples:
            </p>
            <ul className="m-0 p-0 list-none">
              {EXAMPLES.map(([service, url]) => (
                <li key={service}>
                  {service}: <span className="break-all">{url}</span>
                </li>
              ))}
            </ul>
            <a
              href={APPRISE_SERVICES}
              target="_blank"
              rel="noopener noreferrer"
            >
              Every service Apprise supports
            </a>
          </>
        }
      >
        <Input.Password autoComplete="new-password" />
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
      {!urlRefusal && <ApiErrorNotification error={error} />}
      <Form.Item className="m-0">
        <div className="flex justify-end gap-2">
          <Button disabled={isPending} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            loading={isPending}
            disabled={isPending || blocked}
            htmlType="submit"
            type="primary"
          >
            {buttonLabel}
          </Button>
        </div>
      </Form.Item>
    </Form>
  );
};
