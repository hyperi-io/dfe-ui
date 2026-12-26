import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { RbacProtected } from '@/core/components/RbacProtected';
import { IssueRecoveryTokens } from '@/core/components/RecoveryTokens/IssueRecoveryTokens';
import { SectionCard } from '@/core/components/SectionCard';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { formatDateToString } from '@/core/helpers/date.helpers';
import { useFetchRecoveryTokens } from '@/core/hooks/useRecovery';
import { IconKey, IconRefresh, IconShield } from '@repo/dfe-icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';

export const RecoveryTokensCard = () => {
  const { data, error } = useFetchRecoveryTokens();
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
            Each token signs in once, to create or reset a local admin. A new
            set stops the old one working.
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
      {!unavailable && <ApiErrorNotification error={error} />}
      {outcome}
    </SectionCard>
  );

  if (!data) return card();

  const icon = hasSet ? <IconRefresh /> : <IconKey />;

  return (
    <IssueRecoveryTokens hasSet={hasSet}>
      {({ issue, pending, outcome }) =>
        card(
          <RbacProtected action={RbacProtected.rbacActions.account_write}>
            <RbacProtected.Unrestricted>
              <Button
                type="primary"
                icon={icon}
                loading={pending}
                onClick={issue}
              >
                {label}
              </Button>
            </RbacProtected.Unrestricted>
            <RbacProtected.Restricted>
              <Button type="primary" icon={icon} disabled>
                {label}
              </Button>
            </RbacProtected.Restricted>
          </RbacProtected>,
          outcome,
        )
      }
    </IssueRecoveryTokens>
  );
};
