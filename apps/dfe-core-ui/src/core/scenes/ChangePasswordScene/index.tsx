'use client';

import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import {
  ResetPasswordForm,
  TResetPasswordFormValues,
} from '@/core/components/ResetPasswordForm';
import { loginWithNotice } from '@/core/config/loginNotice';
import { useAuthMe } from '@/core/hooks/useAuthMe';
import { useCurrentUserResetPassword } from '@/core/hooks/useCurrentUserResetPassword';
import { useFetchSetupStatus } from '@/core/hooks/useFetchSetupStatus';
import type { TFetchSetupStatusResponse } from '@/core/hooks/useFetchSetupStatus/types';
import { useLogout } from '@/core/hooks/useLogout';
import '@/core/scenes/LoginScene/Login.css';
import { navigateWithReload } from '@/core/utils/navigation';
import { cn } from '@/core/utils/style';
import { IconLogout, IconPrimaryLogoFull } from '@repo/dfe-icons';
import { Alert, Button, Spin } from 'antd';
import { signOut } from 'next-auth/react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  clearPendingReview,
  readPendingReview,
  savePendingReview,
  type TPendingReview,
} from './pendingReviewStorage';

// setup-status reports the local admin only.
const needsMerge = (
  status: TFetchSetupStatusResponse,
  username: string,
): boolean => {
  const git = status.break_glass;
  return (
    status.admin_username === username &&
    git?.enabled === true &&
    git.committed &&
    !git.merged
  );
};

/**
 * The engine's instruction, with this browser's review link where both name one
 * branch: on a forge deployment setup-status never carries the link.
 */
const engineInstruction = (
  held: TPendingReview | null | undefined,
  stored: TPendingReview | null,
): TPendingReview | null => {
  if (!held?.pr_url && !held?.command && !held?.branch) {
    return null;
  }
  const sameBranch = Boolean(held.branch) && stored?.branch === held.branch;
  return !held.pr_url && sameBranch && stored?.pr_url
    ? { ...held, pr_url: stored.pr_url }
    : held;
};

type TView =
  | { kind: 'loading' }
  | { kind: 'form' }
  | { kind: 'review'; pending: TPendingReview | null; fromBrowser?: boolean }
  | { kind: 'unchecked' }
  | { kind: 'completed' };

const HEADINGS = {
  form: 'Set your own password',
  review: 'Password set',
  unchecked: 'Your password',
};

const reviewTitle = (
  pending: TPendingReview | null,
  fromBrowser: boolean,
): string => {
  if (fromBrowser) {
    return 'A merge may still be needed to keep this password';
  }
  return pending
    ? 'Merge the review to keep this password'
    : 'A merge is still needed to keep this password';
};

const PendingReview = ({
  pending,
  fromBrowser = false,
  onContinue,
  secondaryAction,
}: {
  pending: TPendingReview | null;
  /** setup-status couldn't be read, so this is what this browser kept. */
  fromBrowser?: boolean;
  onContinue: () => void;
  secondaryAction: ReactNode;
}) => (
  <div className="flex flex-col gap-3 w-full">
    <Alert
      type="warning"
      showIcon
      title={reviewTitle(pending, fromBrowser)}
      description={
        pending
          ? 'This deployment reviews account changes. The new password works now, but a restart before the review merges brings back the issued one.'
          : 'The new password works now, but the deploy repo has not merged it, and a restart before it does brings back the issued one. Run the merge command shown when the password was set, or ask whoever runs the deploy repo to merge the account review.'
      }
    />
    {fromBrowser && (
      <p className="text-sm">
        From this browser, not confirmed: the deployment couldn&apos;t be asked.
      </p>
    )}
    {pending?.pr_url && (
      <a href={pending.pr_url} target="_blank" rel="noreferrer">
        Open the review
      </a>
    )}
    {pending?.command && !pending.pr_url && (
      <CopyCodeBlock code={pending.command} />
    )}
    {pending?.branch && !pending.pr_url && !pending.command && (
      <p className="text-sm">
        The review is on the branch{' '}
        <code className="break-all">{pending.branch}</code>.
      </p>
    )}
    <div className="flex items-center justify-between">
      {secondaryAction}
      <Button type="primary" onClick={onContinue}>
        Continue
      </Button>
    </div>
  </div>
);

const Unchecked = ({
  onRetry,
  onContinue,
  secondaryAction,
}: {
  onRetry: () => void;
  onContinue: () => void;
  secondaryAction: ReactNode;
}) => (
  <div className="flex flex-col gap-3 w-full">
    <Alert
      type="warning"
      showIcon
      title="Couldn't check whether a merge is needed"
      description="The deployment didn't answer. Where it reviews account changes, a password that hasn't merged is lost at a restart."
    />
    <div className="flex items-center justify-between gap-2">
      {secondaryAction}
      <div className="flex gap-2">
        <Button onClick={onContinue}>Continue</Button>
        <Button type="primary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  </div>
);

export const ChangePasswordScene = () => {
  // The plain login, never back here: the flag brings a flagged sign-in to this screen, and an unflagged one must not land on it.
  const { handleLogout } = useLogout({ callbackUrl: '/login' });
  const [pending, setPending] = useState<TPendingReview | null>(null);
  const { data: me, isLoading: isLoadingMe, refetch: refetchMe } = useAuthMe();
  const {
    data: setupStatus,
    isLoading: isLoadingStatus,
    refetch: refetchStatus,
  } = useFetchSetupStatus();
  const username = me?.user_id ?? '';
  // Read once per account, so clearing it on the way out does not flash the form.
  const stored = useMemo(
    () => (username ? readPendingReview(username) : null),
    [username],
  );

  // A full load: a client navigation reached here through a redirect is deduped and never leaves.
  const enterConsole = () => {
    navigateWithReload('/');
  };

  // The engine ends every session of the account on a change, this one included.
  const signInAgain = () => {
    void signOut({ callbackUrl: loginWithNotice('password-changed') });
  };

  const {
    mutate: changePassword,
    reset: clearChangeError,
    isPending,
    error,
  } = useCurrentUserResetPassword({
    onSuccess: (data) => {
      if (!data.git.merged && data.git.pending) {
        // Kept for the review link, which setup-status doesn't carry.
        if (username) {
          savePendingReview(username, data.git.pending);
        }
        setPending(data.git.pending);
        return;
      }
      if (username) {
        clearPendingReview(username);
      }
      signInAgain();
    },
  });

  const resolveView = (): TView => {
    if (pending) {
      return { kind: 'review', pending };
    }
    if (isLoadingMe || isLoadingStatus) {
      return { kind: 'loading' };
    }
    // An account the engine still holds to an issued password has one thing to do here.
    if (me?.password_change_required) {
      return { kind: 'form' };
    }
    if (!username) {
      return { kind: 'unchecked' };
    }
    // An answer is the engine's word, even one a later failed read has not replaced.
    if (setupStatus) {
      if (!needsMerge(setupStatus, username)) {
        return { kind: 'completed' };
      }
      const held = setupStatus.break_glass?.pending;
      return { kind: 'review', pending: engineInstruction(held, stored) };
    }
    return stored
      ? { kind: 'review', pending: stored, fromBrowser: true }
      : { kind: 'unchecked' };
  };
  const view = resolveView();

  useEffect(() => {
    if (view.kind !== 'completed') {
      return;
    }
    clearPendingReview(username);
    navigateWithReload('/');
  }, [view.kind, username]);

  const onFinish = ({
    current_password = '',
    new_password,
  }: TResetPasswordFormValues) => {
    changePassword({ current_password, new_password });
  };

  const logout = (
    <Button
      type="text"
      className="px-0"
      icon={<IconLogout />}
      onClick={handleLogout}
    >
      Log out
    </Button>
  );

  return (
    <main
      className={cn(
        'h-screen w-full flex flex-col items-center justify-center px-4',
        'bg-tertiary bg-linear-to-r from-tertiary via-secondary to-brand-primary bg-size-[200%_200%]',
      )}
      style={{
        animation: 'gradient 20s ease infinite',
      }}
    >
      <div className="bg-background dark:bg-dark-background rounded-lg p-4 shadow-lg text-foreground dark:text-dark-foreground w-full max-w-[28rem] flex flex-col items-center gap-4">
        <IconPrimaryLogoFull
          className={cn('m-auto', 'text-brand-primary dark:text-white')}
          height={30}
          width={150}
        />
        {view.kind === 'loading' || view.kind === 'completed' ? (
          <Spin />
        ) : (
          <>
            <div className="w-full flex flex-col gap-1">
              <h1 className="text-lg font-medium">{HEADINGS[view.kind]}</h1>
              {view.kind === 'form' && (
                <p className="text-sm text-foreground-muted dark:text-dark-foreground-muted">
                  You signed in with the password this deployment issued. Enter
                  it as your current password, then choose your own, at least 12
                  characters. The issued password stops working once you do, and
                  you sign in again with the new one.
                </p>
              )}
            </div>

            {view.kind === 'review' && (
              <PendingReview
                pending={view.pending}
                fromBrowser={view.fromBrowser}
                // A review shown right after the change: that change ended this session.
                onContinue={pending ? signInAgain : enterConsole}
                secondaryAction={logout}
              />
            )}
            {view.kind === 'unchecked' && (
              <Unchecked
                onRetry={() => {
                  void refetchMe();
                  void refetchStatus();
                }}
                onContinue={enterConsole}
                secondaryAction={logout}
              />
            )}
            {view.kind === 'form' && (
              <ResetPasswordForm
                id="change-password-form"
                askCurrentPassword
                onFinish={onFinish}
                onValuesChange={() => clearChangeError()}
                error={error}
                isPending={isPending}
                submitText="Set password"
                secondaryAction={logout}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
};
