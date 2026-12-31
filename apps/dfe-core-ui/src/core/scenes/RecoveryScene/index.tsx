'use client';

import {
  ResetPasswordForm,
  type TResetPasswordFormValues,
} from '@/core/components/ResetPasswordForm';
import { loginWithNotice } from '@/core/config/loginNotice';
import { useLogout } from '@/core/hooks/useLogout';
import { useRecoverAdmin } from '@/core/hooks/useRecovery';
import '@/core/scenes/LoginScene/Login.css';
import { cn } from '@/core/utils/style';
import { IconLogout, IconPrimaryLogoFull } from '@repo/dfe-icons';
import { Button } from 'antd';
import { signOut } from 'next-auth/react';

/** All a recovery session may do: make or reset one local admin, or sign out. */
export const RecoveryScene = () => {
  const { handleLogout } = useLogout({ callbackUrl: '/login' });
  const {
    mutate: recover,
    reset,
    isPending,
    error,
    data: recovered,
  } = useRecoverAdmin({
    // Making the admin ends the recovery session on the engine.
    onSuccess: ({ action }) =>
      void signOut({ callbackUrl: loginWithNotice(`admin-${action}`) }),
  });

  const onFinish = ({
    username = '',
    new_password,
  }: TResetPasswordFormValues) => {
    recover({ username, password: new_password });
  };

  return (
    <main
      className={cn(
        'h-screen w-full flex flex-col items-center overflow-y-auto p-4',
        'bg-tertiary bg-linear-to-r from-tertiary via-secondary to-brand-primary bg-size-[200%_200%]',
      )}
      style={{
        animation: 'gradient 20s ease infinite',
      }}
    >
      <div className="my-auto bg-background dark:bg-dark-background rounded-lg p-4 shadow-lg text-foreground dark:text-dark-foreground w-full max-w-[28rem] flex flex-col items-center gap-4">
        <IconPrimaryLogoFull
          className={cn('m-auto', 'text-brand-primary dark:text-white')}
          height={30}
          width={150}
        />
        <div className="w-full flex flex-col gap-1">
          <h1 className="text-lg font-medium">Recover admin access</h1>
          <p className="text-sm text-foreground-muted dark:text-dark-foreground-muted">
            This session can do one thing. Name a new account to create a local
            admin, or an existing local admin to give it a new password. Then
            sign in as that admin.
          </p>
          <p className="text-sm text-foreground-muted dark:text-dark-foreground-muted">
            The built-in admin and breakglass accounts can&apos;t be used here.
            The recovery token is used up once a name is accepted. If a save
            fails, try the same name again here before you sign out.
          </p>
        </div>
        {recovered && (
          <p role="status" className="w-full text-sm font-medium">
            The admin {recovered.username} is ready. Sign out, then sign in as
            that admin.
          </p>
        )}
        <ResetPasswordForm
          id="recover-admin-form"
          className="w-full"
          askUsername
          onFinish={onFinish}
          onValuesChange={() => reset()}
          error={error}
          isPending={isPending}
          // One request at a time, and none once an admin has come of it.
          disabled={isPending || !!recovered}
          submitText="Create or reset admin"
          secondaryAction={
            <Button
              type="text"
              className="mr-auto px-0"
              icon={<IconLogout />}
              disabled={false}
              onClick={handleLogout}
            >
              Sign out
            </Button>
          }
        />
      </div>
    </main>
  );
};
