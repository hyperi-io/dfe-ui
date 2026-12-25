import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  useIssueRecoveryTokens,
  type TIssuedRecoveryTokens,
} from '@/core/hooks/useRecovery';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { HeldNotice } from './HeldNotice';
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
  /** The button, so the caller dresses and gates it. */
  children: (issue: () => void, pending: boolean) => ReactNode;
}) => {
  const queryClient = useQueryClient();
  const verb = hasSet ? 'replace' : 'change';
  const reauth = useReauthGrant('recovery-tokens', 'setting', verb);
  const { data, error, isPending, mutate, reset } = useIssueRecoveryTokens();
  // Fixed at the click, since the status may be read again while the set is open.
  const [replaces, setReplaces] = useState(false);
  const [held, setHeld] = useState<TIssuedRecoveryTokens['git']>();

  const issue = () => {
    reset();
    reauth.ask((grant) => {
      setReplaces(hasSet);
      mutate(grant);
    });
  };

  const close = () => {
    setHeld(data?.live === false ? data.git : undefined);
    reset();
    void queryClient.invalidateQueries({
      queryKey: QUERY_KEYS.recovery.tokens(),
    });
  };

  return (
    <>
      {children(issue, isPending)}
      <ApiErrorNotification className="w-full" error={error} />
      {held && <HeldNotice git={held} replaces={replaces} />}
      {reauth.modal}
      {data && (
        <TokensModal issued={data} replaces={replaces} onClose={close} />
      )}
    </>
  );
};
