'use client';

import { Form } from '@/core/components/Form';
import { FormNotification } from '@/core/components/FormNotification';
import {
  RECOVERY_PATH,
  RECOVERY_TOKEN_PROVIDER_ID,
} from '@/core/config/authSession';
import { navigateWithReload } from '@/core/utils/navigation';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { Button, Input } from 'antd';
import { signIn } from 'next-auth/react';
import { useState } from 'react';
import z from 'zod';

/** Every recovery token starts with this. */
const TOKEN_PREFIX = 'dfe_rt_';

const formSchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, { message: 'Enter a recovery token' })
    .refine((value) => value.split(TOKEN_PREFIX).length <= 2, {
      message: 'Paste one token only',
    }),
});
type FormData = z.infer<typeof formSchema>;

/** Sign in with a recovery token, which opens the one screen that recovers an admin. */
export const RecoveryTokenForm = ({ onBack }: { onBack: () => void }) => {
  const [form] = Form.useForm<FormData>();
  const formValidation = useAntdZodResolver<FormData>(formSchema);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async ({ token }: FormData) => {
    setPending(true);
    setError(null);
    const res = await signIn(RECOVERY_TOKEN_PROVIDER_ID, {
      redirect: false,
      token: token.trim(),
      // The default is this page's address, whose own `error` would read as a failure.
      callbackUrl: RECOVERY_PATH,
    }).catch(() => undefined);
    if (res?.ok && !res.error) {
      navigateWithReload(RECOVERY_PATH);
      return;
    }
    const reason = res?.error !== 'CredentialsSignin' && res?.error;
    setError(reason || 'Unable to sign in. Please try again.');
    setPending(false);
  };

  return (
    <div className="w-full flex flex-col gap-3">
      <p className="text-sm">
        A recovery token creates or resets one local admin, which spends it.
      </p>
      <Form
        className="w-full"
        form={form}
        initialValues={{ token: '' }}
        onFinish={onSubmit}
        onValuesChange={() => setError(null)}
        disabled={pending}
      >
        <Form.Item name="token" label="Recovery token" rules={[formValidation]}>
          <Input.Password autoComplete="off" autoFocus />
        </Form.Item>
        {error && <FormNotification text={error} type="error" />}
        <div className="flex items-center justify-between">
          <Button
            type="link"
            className="px-0 text-secondary dark:text-tertiary"
            onClick={onBack}
          >
            Back to sign in
          </Button>
          <Button loading={pending} type="primary" htmlType="submit">
            Continue
          </Button>
        </div>
      </Form>
    </div>
  );
};
