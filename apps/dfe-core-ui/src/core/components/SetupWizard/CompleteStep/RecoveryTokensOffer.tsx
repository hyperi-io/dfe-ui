import { IssueRecoveryTokens } from '@/core/components/RecoveryTokens/IssueRecoveryTokens';
import { useFetchRecoveryTokens } from '@/core/hooks/useRecovery';
import { Button } from 'antd';

/** The first set, offered once setup is done. Nothing shows where the deployment cannot keep one. */
export const RecoveryTokensOffer = () => {
  const { data } = useFetchRecoveryTokens();
  if (!data) return null;
  const hasSet = data.issued > 0;

  return (
    <section className="mt-8 flex flex-col items-start gap-3">
      <h2 className="text-xl font-light">Recovery tokens</h2>
      <p className="text-lg font-extralight">
        {hasSet
          ? 'A set has been issued. Issuing a new one stops the old set working.'
          : 'A way back in if no admin can sign in. Each token works once, and only to create or reset a local admin. You can skip this and issue them later from Security accounts in Settings.'}
      </p>
      <IssueRecoveryTokens hasSet={hasSet}>
        {({ issue, pending, waiting, outcome }) => (
          <>
            <Button
              type={waiting ? 'default' : 'primary'}
              loading={pending}
              onClick={issue}
            >
              {hasSet ? 'Issue a new set' : 'Issue recovery tokens'}
            </Button>
            {outcome}
          </>
        )}
      </IssueRecoveryTokens>
    </section>
  );
};
