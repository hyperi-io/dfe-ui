import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  CreateAccountForm,
  CreateAccountFormData,
} from '@/core/components/CreateAccountForm';
import { loginFailureText } from '@/core/components/LoginLocalOidcSwitch/LocalLoginForm';
import { NotificationCard } from '@/core/components/NotificationCard';
import { useCreateAccount } from '@/core/hooks/useCreateAccount';
import { useLogin } from '@/core/hooks/useLogin';
import { Button, Spin } from 'antd';
import { useState } from 'react';

// The first account administers the deployment.
const FIRST_ACCOUNT_GROUPS = ['dfe-admins'];

export const ConfigureLocalUser = ({ goNext }: { goNext: () => void }) => {
  const [loginValues, setLoginValues] = useState<{
    username: string;
    password: string;
  }>({ username: '', password: '' });
  const reauth = useReauthGrant(loginValues.username, 'account', 'create');
  const {
    mutate: login,
    isPending: isLoginPending,
    error: loginError,
  } = useLogin({
    redirectOnSuccess: false,
    onSuccess: () => {
      goNext();
    },
  });

  const {
    mutate: createAccount,
    isPending: isCreateAccountPending,
    isSuccess: isCreated,
    error: createAccountError,
  } = useCreateAccount({
    reauth: reauth.grant,
    onSuccess: () => {
      reauth.drop();
      login(loginValues);
    },
  });

  const handleFinish = (values: CreateAccountFormData) => {
    setLoginValues({ username: values.username, password: values.password });
    reauth.ask(() =>
      createAccount({
        ...values,
        groups: FIRST_ACCOUNT_GROUPS,
        phone: values.phone ?? '',
        name: values.name ?? '',
        org: '',
      }),
    );
  };

  return (
    <div className="flex flex-col gap-2">
      {reauth.modal}
      <NotificationCard
        title="Create your own account"
        description="Setup needs one before you can continue. You can add more users later."
      />
      {/* A second submit after the create would only be rejected. */}
      {!isCreated && (
        <CreateAccountForm
          onFinish={handleFinish}
          error={createAccountError}
          isPending={isCreateAccountPending}
          initialValues={{
            username: '',
            password: '',
            groups: FIRST_ACCOUNT_GROUPS,
            email: '',
            phone: '',
            name: '',
          }}
          disabledFields={{ groups: true }}
          hiddenFields={{ org: true }}
        />
      )}

      {isLoginPending && (
        <span className="flex justify-center items-center gap-2">
          <Spin /> We&apos;re busy logging you in...
        </span>
      )}

      {loginError && (
        <NotificationCard
          title="Your account was created, but sign-in failed"
          description={loginFailureText(loginError)}
          type="error"
          action={
            <Button loading={isLoginPending} onClick={() => login(loginValues)}>
              Sign in again
            </Button>
          }
        />
      )}
    </div>
  );
};
