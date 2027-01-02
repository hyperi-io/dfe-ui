import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import {
  IssueRecoveryTokens,
  ONLY_ADMINS_ISSUE,
  useCanIssueRecoveryTokens,
} from '@/core/components/RecoveryTokens/IssueRecoveryTokens';
import { SectionCard } from '@/core/components/SectionCard';
import { Tooltip } from '@/core/components/Tooltip';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { formatDateToString } from '@/core/helpers/date.helpers';
import { useFetchRecoveryTokens } from '@/core/hooks/useRecovery';
import { IconKey, IconRefresh, IconShield } from '@repo/dfe-icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';

export const RecoveryTokensCard = () => {
  const { data, error, refetch, isFetching } = useFetchRecoveryTokens();
  const isAdmin = useCanIssueRecoveryTokens();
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
            admin, which spends it. A new set stops the old one working once it
            is live.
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
            <Tooltip title={ONLY_ADMINS_ISSUE}>{button}</Tooltip>
          ),
          outcome,
        );
      }}
    </IssueRecoveryTokens>
  );
};
