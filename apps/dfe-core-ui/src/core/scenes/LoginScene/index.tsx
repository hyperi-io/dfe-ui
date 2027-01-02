'use client';

import { LoginLocalOidcSwitch } from '@/core/components/LoginLocalOidcSwitch';
import { NotificationCard } from '@/core/components/NotificationCard';
import { loginNotice } from '@/core/config/loginNotice';
import { type TLoginRefusal } from '@/core/config/loginRefusal';
import { LOGIN_MUTATION_KEY } from '@/core/hooks/useLogin';
import { RecoveryTokenForm } from '@/core/scenes/LoginScene/RecoveryTokenForm';
import { cn } from '@/core/utils/style';
import { IconCircleCheckFilled, IconPrimaryLogoFull } from '@repo/dfe-icons';
import { useIsMutating } from '@tanstack/react-query';
import { Alert, Button } from 'antd';
import { useState, type ReactNode } from 'react';
import './Login.css';

const Login = ({
  callbackUrl,
  children,
  notice,
  failure,
}: {
  callbackUrl: string;
  children?: ReactNode;
  notice?: string;
  failure?: TLoginRefusal;
}) => {
  const shown = loginNotice(notice);
  const [byToken, setByToken] = useState(false);
  // A password sign-in in flight redirects when it answers.
  const signingIn = useIsMutating({ mutationKey: LOGIN_MUTATION_KEY }) > 0;
  // Back from the token form, focus returns to the link that opened it.
  const [returned, setReturned] = useState(false);
  return (
    <main
      className={cn(
        'h-screen w-full flex flex-col items-center justify-center',
        'bg-tertiary bg-linear-to-r from-tertiary via-secondary to-brand-primary bg-size-[200%_200%]',
      )}
      style={{
        animation: 'gradient 20s ease infinite',
      }}
    >
      <div className="bg-background dark:bg-dark-background rounded-lg p-4 shadow-lg text-foreground dark:text-dark-foreground min-w-[min(24rem,calc(100vw-1rem))] max-w-[28rem] flex flex-col items-center gap-4">
        <IconPrimaryLogoFull
          className={cn('m-auto', 'text-brand-primary dark:text-white')}
          height={30}
          width={150}
        />
        {failure && (
          <Alert
            className="w-full"
            type="error"
            showIcon
            title={failure.title}
            description={failure.description}
          />
        )}
        {shown && (
          <NotificationCard
            className="w-full"
            type="success"
            icon={<IconCircleCheckFilled />}
            title={shown.title}
            description={shown.description}
          />
        )}
        {children ?? (
          <>
            {byToken && (
              <RecoveryTokenForm
                onBack={() => {
                  setByToken(false);
                  setReturned(true);
                }}
              />
            )}
            {/* Hidden rather than removed, so what was typed is still there on the way back. */}
            <div className="w-full flex flex-col items-center" hidden={byToken}>
              <LoginLocalOidcSwitch
                callbackUrl={callbackUrl}
                className="min-h-45"
                active={!byToken}
              />
            </div>
            {!byToken && (
              <Button
                type="link"
                size="small"
                className="self-start px-0 text-secondary dark:text-tertiary"
                autoFocus={returned}
                disabled={signingIn}
                onClick={() => setByToken(true)}
              >
                Use a recovery token
              </Button>
            )}
          </>
        )}
      </div>
    </main>
  );
};

export const LoginScene = ({
  callbackUrl = '/',
  children,
  notice,
  failure,
}: {
  callbackUrl?: string;
  /** Shown in place of the sign-in form, such as the link step of an OIDC sign-in. */
  children?: ReactNode;
  /** A LOGIN_NOTICE_PARAM value; anything unknown shows nothing. */
  notice?: string;
  /** Why the last sign-in did not complete, shown above the form so the user can try again. */
  failure?: TLoginRefusal;
}) => {
  return (
    <Login callbackUrl={callbackUrl} notice={notice} failure={failure}>
      {children}
    </Login>
  );
};
