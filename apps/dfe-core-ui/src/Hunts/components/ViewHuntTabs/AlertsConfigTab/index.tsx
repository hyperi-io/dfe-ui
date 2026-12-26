import {
  AwaitingReviewNote,
  REVIEW_DETAIL,
} from '@/core/components/AwaitingReview';
import { EmptyDetail } from '@/core/components/EmptyDetail';
import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { useFetchInfiniteFilteredAlerts } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts';
import { useHeldAlertLinks } from '@/Hunts/hooks/useHeldAlertLinks';
import { Alert, Spin } from 'antd';
import { AlertCard } from './AlertCard';
import { CreateAlertModal } from './CreateAlertModal';

export const AlertsConfigTab = ({ huntName }: { huntName: string }) => {
  const {
    data: { items: alerts },
    isLoading,
    error,
    loadMoreRef,
  } = useFetchInfiniteFilteredAlerts({
    hunt: huntName,
  });
  const canWrite = useRbac({
    action: RbacProtected.rbacActions.alert_write,
  }).isAuthorized;
  // A link that has since merged is in the list, so it no longer waits.
  const waiting = useHeldAlertLinks(huntName).filter(
    (link) => !alerts.some((alert) => alert.name === link.name),
  );

  if (isLoading) {
    return (
      <>
        <Spin /> <p className="sr-only">Loading alert destinations</p>
      </>
    );
  }

  if (error) {
    return (
      <GenericErrorCard
        title="Error fetching alert destinations"
        description={error.message}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <NotificationCard
        title="Alert destinations"
        description={`This hunt notifies each enabled destination when a run writes results.${
          canWrite ? '' : ' Your role can view them but not change them.'
        }`}
        action={canWrite && <CreateAlertModal huntName={huntName} />}
      />
      {waiting.map((link) => (
        <Alert
          key={link.name}
          type="warning"
          showIcon
          title={`Adding ${link.name} is waiting for review`}
          description={
            <AwaitingReviewNote detail={REVIEW_DETAIL.alertAdd} review={link} />
          }
        />
      ))}
      {alerts.length === 0 && waiting.length === 0 && (
        <EmptyDetail
          title="No destinations"
          description="No destination is set for this hunt"
        />
      )}
      {alerts.length > 0 && (
        <ul className="flex flex-col gap-2">
          {alerts.map((alert) => (
            <li key={alert.name}>
              <AlertCard alert={alert} />
            </li>
          ))}
        </ul>
      )}
      <div ref={loadMoreRef} />
    </div>
  );
};
