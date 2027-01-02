import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import {
  IssueRecoveryTokens,
  ONLY_ADMINS_ISSUE,
  useCanIssueRecoveryTokens,
} from '@/core/components/RecoveryTokens/IssueRecoveryTokens';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { useFetchRecoveryTokens } from '@/core/hooks/useRecovery';
import { Button } from 'antd';

/** Offers to issue a set once setup is done, unless the deployment can't keep one. */
export const RecoveryTokensOffer = () => {
  const { data, error, refetch, isFetching } = useFetchRecoveryTokens();
  const canIssue = useCanIssueRecoveryTokens();
  const unavailable =
    getApiErrorResponseBody(error)?.code === 'recovery_tokens_unavailable';
  if (!data && (!error || unavailable)) return null;
  const failure = error && (
    // Solid, so the error reads on the setup wizard's gradient.
    <div className="mt-8 flex flex-col items-start gap-3 rounded-md bg-background dark:bg-dark-background p-3 text-foreground dark:text-dark-foreground">
      <p>Couldn&apos;t check for recovery tokens.</p>
      <ApiErrorNotification className="w-full" error={error} />
      <Button loading={isFetching} onClick={() => void refetch()}>
        Retry
      </Button>
    </div>
  );
  if (!data) return failure;
  const hasSet = data.issued > 0;

  return (
    <section className="mt-8 flex flex-col items-start gap-3">
      <h2 className="text-xl font-light">Recovery tokens</h2>
      <p className="text-lg font-extralight">
        {hasSet
          ? 'A set has been issued. A new one replaces it once live.'
          : 'A way back in if no admin can sign in. Each token creates or resets one local admin, which spends it. You can skip this and issue them later from Security accounts in Settings.'}
      </p>
      <IssueRecoveryTokens hasSet={hasSet}>
        {({ issue, pending, waiting, outcome }) => (
          <>
            <Button
              type={waiting ? 'default' : 'primary'}
              loading={pending}
              // A set may have been issued since the status was last read.
              disabled={!canIssue || !!error}
              // Solid, so the disabled label reads on the setup wizard's gradient.
              className="disabled:bg-background! disabled:text-foreground/60! dark:disabled:bg-dark-background! dark:disabled:text-dark-foreground/60!"
              onClick={issue}
            >
              {hasSet ? 'Issue a new set' : 'Issue recovery tokens'}
            </Button>
            {!canIssue && <p>{ONLY_ADMINS_ISSUE}</p>}
            {outcome}
            {failure}
          </>
        )}
      </IssueRecoveryTokens>
    </section>
  );
};
