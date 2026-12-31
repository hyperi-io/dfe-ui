import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { IssueRecoveryTokens } from '@/core/components/RecoveryTokens/IssueRecoveryTokens';
import { SectionCard } from '@/core/components/SectionCard';
import { Tooltip } from '@/core/components/Tooltip';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { formatDateToString } from '@/core/helpers/date.helpers';
import { useAuthMe } from '@/core/hooks/useAuthMe';
import { useFetchRecoveryTokens } from '@/core/hooks/useRecovery';
import { IconKey, IconRefresh, IconShield } from '@repo/dfe-icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';

export const RecoveryTokensCard = () => {
  const { data, error, refetch, isFetching } = useFetchRecoveryTokens();
  const { data: me } = useAuthMe();
  // The engine issues only to a caller who could grant the admin role.
  const isAdmin = !!me?.permissions?.includes('*');
  const unavailable =
    getApiErrorResponseBody(error)?.code === 'recovery_tokens_unavailable';
  const hasSet = !!data && data.issued > 0;
  const label = hasSet ? 'Issue new set' : 'Issue recovery tokens';

  const card = (action?: ReactNode, outcome?: ReactNode) => (
    <SectionCard
      icon={<IconShield />}
      title="Recovery tokens"
      description={
        <>
          <p>
            Each token opens a recovery session that creates or resets one local
            admin, which spends it. A new set stops the old one working.
          </p>
          {unavailable && (
            <p>
              This deployment has no deploy repo to keep them in. Enable gitops
              to issue them.
            </p>
          )}
          {data && !hasSet && <p>No set has been issued.</p>}
          {hasSet && (
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
              <dt>Issued:</dt>
              <dd>{formatDateToString(data.issued_at)} UTC</dd>
              <dt>Issued by:</dt>
              <dd>{data.issued_by}</dd>
              <dt>Unused:</dt>
              <dd>
                {data.remaining} of {data.issued}
              </dd>
            </dl>
          )}
        </>
      }
      rightTitleSlot={action}
    >
      {!unavailable && error && (
        <div className="flex flex-col items-start gap-2">
          <ApiErrorNotification className="w-full" error={error} />
          <Button loading={isFetching} onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      )}
      {outcome}
    </SectionCard>
  );

  if (!data) return card();

  const icon = hasSet ? <IconRefresh /> : <IconKey />;

  return (
    <IssueRecoveryTokens hasSet={hasSet}>
      {({ issue, pending, waiting, outcome }) => {
        const button = (
          <Button
            type={waiting ? 'default' : 'primary'}
            icon={icon}
            loading={pending}
            // What the card shows may be out of date while the last read failed.
            disabled={!isAdmin || !!error}
            onClick={issue}
          >
            {label}
          </Button>
        );
        return card(
          isAdmin ? (
            button
          ) : (
            <Tooltip title="Only an admin can issue recovery tokens.">
              {button}
            </Tooltip>
          ),
          outcome,
        );
      }}
    </IssueRecoveryTokens>
  );
};
