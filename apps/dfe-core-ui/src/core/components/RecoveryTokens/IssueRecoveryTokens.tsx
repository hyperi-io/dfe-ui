import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { DrawerChangeContext } from '@/core/components/Drawer/DrawerChangeContext';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useAuthMe } from '@/core/hooks/useAuthMe';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  useFetchRecoveryTokens,
  type TIssuedRecoveryTokens,
  useIssueRecoveryTokens,
} from '@/core/hooks/useRecovery';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { HeldNotice } from './HeldNotice';
import { TokensModal } from './TokensModal';

export const ONLY_ADMINS_ISSUE = 'Only an admin can issue recovery tokens.';

/** The engine issues only to a caller who could grant the admin role. */
export const useCanIssueRecoveryTokens = () =>
  !!useAuthMe().data?.permissions?.includes('*');

/**
 * Issue a set behind the re-auth dialog and show it once.
 * Keep it mounted while the set is open: unmounting loses the tokens.
 */
export const IssueRecoveryTokens = ({
  hasSet,
  children,
}: {
  hasSet: boolean;
  /** The caller dresses and gates the button, and places the outcome. */
  children: (state: {
    issue: () => void;
    pending: boolean;
    /** A set is held for review. */
    waiting: boolean;
    outcome: ReactNode;
  }) => ReactNode;
}) => {
  const queryClient = useQueryClient();
  const reauth = useReauthGrant(
    'recovery-tokens',
    'setting',
    hasSet ? 'replace' : 'issue',
    hasSet ? 'the recovery tokens' : 'recovery tokens',
  );
  const { data, error, isPending, mutate, reset } = useIssueRecoveryTokens();
  const { data: status } = useFetchRecoveryTokens();
  // Fixed at the click, since the status may be read again while the set is open.
  const [replaces, setReplaces] = useState(false);
  // The button that was used, to hand focus back to.
  const [button, setButton] = useState<HTMLElement | null>(null);
  // The engine names the review a new set waits on, whoever issued it.
  // Its status can't name a review it can't read, so the issue's own answer stands until another set goes live.
  const [asked, setAsked] = useState<{
    pending: TIssuedRecoveryTokens['git']['pending'];
    issuedAt: string | null | undefined;
  }>();
  const held =
    status?.pending ??
    (asked && asked.issuedAt === status?.issued_at ? asked.pending : null);
  const waiting = !!held;

  const issue = () => {
    setButton(document.activeElement as HTMLElement | null);
    reset();
    reauth.ask((grant) => {
      // A set with no token left has nothing to keep working.
      setReplaces(!!status && status.remaining > 0);
      mutate(grant);
    });
  };

  const close = () => {
    if (data && !data.live) {
      setAsked({ pending: data.git.pending, issuedAt: status?.issued_at });
    }
    reset();
    void queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.recovery.tokens(),
    });
    // After the dialog has gone, which would otherwise drop focus on the page.
    setTimeout(() => button?.focus());
  };

  return (
    <>
      {children({
        issue,
        pending: isPending,
        waiting,
        outcome: (
          <>
            <ApiErrorNotification className="w-full" error={error} />
            {held && !data && (
              <HeldNotice
                pending={held}
                replaces={(status?.remaining ?? 0) > 0}
              />
            )}
          </>
        ),
      })}
      {/* The password typed here is nothing a drawer could lose, so it doesn't mark one changed. */}
      <DrawerChangeContext.Provider value={null}>
        <div className="contents" onInput={(event) => event.stopPropagation()}>
          {reauth.modal}
          {/* Stays through a failed request, to give back the history entry it took. */}
          {(isPending || data || error) && (
            <TokensModal
              issued={data}
              pending={isPending}
              replaces={replaces}
              onClose={close}
            />
          )}
        </div>
      </DrawerChangeContext.Provider>
    </>
  );
};
