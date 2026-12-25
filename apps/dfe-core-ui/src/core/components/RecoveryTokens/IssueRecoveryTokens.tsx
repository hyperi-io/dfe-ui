import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { DrawerChangeContext } from '@/core/components/Drawer/DrawerChangeContext';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  useFetchRecoveryTokens,
  useIssueRecoveryTokens,
} from '@/core/hooks/useRecovery';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { HeldNotice } from './HeldNotice';
import { readHeldSet, storeHeldSet } from './heldSet';
import { TokensModal } from './TokensModal';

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
  const [held, setHeld] = useState(readHeldSet);
  // The button that was used, to hand focus back to.
  const [button, setButton] = useState<HTMLElement | null>(null);
  // The status names the set in use, so a held one is accepted once it matches.
  const waiting = !!held && held.issued_at !== status?.issued_at;

  const issue = () => {
    setButton(document.activeElement as HTMLElement | null);
    reset();
    reauth.ask((grant) => {
      setReplaces(hasSet);
      mutate(grant, {
        onSuccess: (issued) => {
          const next = issued.live
            ? undefined
            : {
                issued_at: issued.issued_at,
                replaces: hasSet,
                git: issued.git,
              };
          storeHeldSet(next);
          setHeld(next);
        },
      });
    });
  };

  const close = () => {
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
            {held && waiting && !data && (
              <HeldNotice git={held.git} replaces={held.replaces} />
            )}
          </>
        ),
      })}
      {/* The password typed here is nothing a drawer could lose, so it does not mark one changed. */}
      <DrawerChangeContext.Provider value={null}>
        <div className="contents" onInput={(event) => event.stopPropagation()}>
          {reauth.modal}
          {data && (
            <TokensModal issued={data} replaces={replaces} onClose={close} />
          )}
        </div>
      </DrawerChangeContext.Provider>
    </>
  );
};
