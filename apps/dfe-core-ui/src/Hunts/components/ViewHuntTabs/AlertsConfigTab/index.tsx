import { EmptyDetail } from '@/core/components/EmptyDetail';
import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { useFetchInfiniteFilteredAlerts } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts';
import { Spin } from 'antd';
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
  const canWriteDestinations = useRbac({
    action: RbacProtected.rbacActions.alert_write,
  }).isAuthorized;
  const canEditHunt = useRbac({
    action: RbacProtected.rbacActions.hunt_write,
  }).isAuthorized;
  const canChange = canWriteDestinations || canEditHunt;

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
        variant="subtle"
        title="Alert destinations"
        description={`A destination is shared by name, and each hunt links to the ones it uses. This hunt notifies each enabled one when a run writes results.${
          canChange ? '' : ' Your role can view them but not change them.'
        }`}
        action={
          canChange && (
            <CreateAlertModal
              huntName={huntName}
              listed={alerts.map((alert) => alert.name)}
              canCreate={canWriteDestinations}
              canLink={canEditHunt}
            />
          )
        }
      />
      {alerts.length === 0 && (
        <EmptyDetail
          title="No destinations"
          description="No destination is set for this hunt"
        />
      )}
      {alerts.length > 0 && (
        <ul className="flex flex-col gap-2">
          {alerts.map((alert) => (
            <li key={alert.name}>
              <AlertCard alert={alert} huntName={huntName} />
            </li>
          ))}
        </ul>
      )}
      <div ref={loadMoreRef} />
    </div>
  );
};
