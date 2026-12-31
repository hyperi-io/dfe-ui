import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Form } from '@/core/components/Form';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { cn } from '@/core/utils/style';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { newPasswordSchema } from '@/core/validationSchemas/password.schema';
import { STORE_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { Button, FormProps, Input } from 'antd';
import type { ReactNode } from 'react';
import z from 'zod';

/** The engine's answer when the current password given with a self change is wrong. */
const INVALID_CURRENT_PASSWORD_CODE = 'invalid_current_password';

const CURRENT_PASSWORD_REFUSED = 'That is not your current password.';

// Confirm checks only that it matches, so a length rule is reported once, on New.
const newPasswords = z.object({
  new_password: newPasswordSchema,
  confirm_password: z.string(),
});
const passwordsMatch = {
  check: (data: { new_password: string; confirm_password: string }) =>
    data.new_password === data.confirm_password,
  params: { path: ['confirm_password'], message: 'Passwords do not match' },
};

const formSchema = newPasswords.refine(
  passwordsMatch.check,
  passwordsMatch.params,
);
const withCurrentSchema = newPasswords
  .extend({
    current_password: z
      .string()
      .min(1, { message: 'Enter your current password' }),
  })
  .refine(passwordsMatch.check, passwordsMatch.params);
const withUsernameSchema = newPasswords
  .extend({
    username: z
      .string()
      .min(1, { message: 'Username is required' })
      .refine((v) => STORE_NAME_VALIDATOR.regex.test(v), {
        message: STORE_NAME_VALIDATOR.message('Username'),
      }),
  })
  .refine(passwordsMatch.check, passwordsMatch.params);

export type TResetPasswordFormValues = z.infer<typeof formSchema> & {
  current_password?: string;
  username?: string;
};

interface ResetPasswordFormProps extends FormProps<TResetPasswordFormValues> {
  error?: Error | null;
  isPending?: boolean;
  submitText?: string;
  /** Rendered at the start of the action row, opposite the submit button. */
  secondaryAction?: ReactNode;
  /** An account changing its own password proves the current one as well. */
  askCurrentPassword?: boolean;
  /** For a form that names the account as well. */
  askUsername?: boolean;
  onCancel?: () => void;
}
export const ResetPasswordForm = ({
  id = 'reset-password-form',
  onFinish,
  error,
  isPending,
  submitText = 'Reset Password',
  secondaryAction,
  askCurrentPassword = false,
  askUsername = false,
  onCancel,
  disabled = false,
  ...formProps
}: ResetPasswordFormProps) => {
  const [form] = Form.useForm<TResetPasswordFormValues>();
  const ownSchema = askCurrentPassword ? withCurrentSchema : formSchema;
  const formValidation = useAntdZodResolver<TResetPasswordFormValues>(
    askUsername ? withUsernameSchema : ownSchema,
  );
  const currentRefused =
    askCurrentPassword &&
    getApiErrorResponseBody(error)?.code === INVALID_CURRENT_PASSWORD_CODE;

  const held = isPending || disabled;

  const handleFinish = (values: TResetPasswordFormValues) => {
    onFinish?.(values);
  };
  return (
    <Form
      id={id}
      form={form}
      onFinish={handleFinish}
      initialValues={{
        ...(askCurrentPassword ? { current_password: '' } : {}),
        ...(askUsername ? { username: '' } : {}),
        new_password: '',
        confirm_password: '',
      }}
      disabled={disabled}
      {...formProps}
    >
      {askUsername && (
        <Form.Item name="username" label="Username" rules={[formValidation]}>
          <Input autoComplete="username" autoFocus disabled={held} />
        </Form.Item>
      )}
      {askCurrentPassword && (
        <Form.Item
          name="current_password"
          label="Current Password"
          rules={[formValidation]}
          {...(currentRefused
            ? { validateStatus: 'error', help: CURRENT_PASSWORD_REFUSED }
            : {})}
        >
          <Input.Password autoComplete="current-password" disabled={held} />
        </Form.Item>
      )}
      <Form.Item
        name="new_password"
        label="New Password"
        rules={[formValidation]}
      >
        <Input.Password autoComplete="new-password" disabled={held} />
      </Form.Item>
      <Form.Item
        name="confirm_password"
        label="Confirm Password"
        rules={[formValidation]}
      >
        <Input.Password autoComplete="new-password" disabled={held} />
      </Form.Item>

      <ApiErrorNotification error={currentRefused ? null : error} />

      <div className={cn('flex items-center justify-end gap-2')}>
        {secondaryAction}

        {onCancel && (
          <Button type="default" disabled={held} onClick={onCancel}>
            Cancel
          </Button>
        )}

        <Button type="primary" htmlType="submit" loading={isPending}>
          {submitText}
        </Button>
      </div>
    </Form>
  );
};
