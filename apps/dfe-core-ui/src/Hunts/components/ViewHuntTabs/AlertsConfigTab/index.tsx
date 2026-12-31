import {
  AwaitingReviewNote,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { EmptyDetail } from '@/core/components/EmptyDetail';
import { FormNotification } from '@/core/components/FormNotification';
import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { useFetchInfiniteFilteredAlerts } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts';
import type { ReviewFields } from '@/core/config/api/client.types';
import { Button, Spin } from 'antd';
import { useState } from 'react';
import { AlertCard } from './AlertCard';
import { CreateAlertModal } from './CreateAlertModal';

/** A write on one destination that waits for review. */
export type TDestinationHeld = {
  name: string;
  detail: string;
  review: ReviewFields;
};

export const AlertsConfigTab = ({ huntName }: { huntName: string }) => {
  const [held, setHeld] = useState<TDestinationHeld>();
  const {
    data: { items: alerts },
    isPending,
    isLoadingError,
    error,
    refetch,
    loadMoreRef,
    isFetchingNextPage,
  } = useFetchInfiniteFilteredAlerts({
    hunt: huntName,
  });
  const canWriteDestinations = useRbac({
    action: RbacProtected.rbacActions.alert_write,
  }).isAuthorized;
  const canEditHunt = useRbac({
    action: RbacProtected.rbacActions.hunt_write,
  }).isAuthorized;
  const canDelete = useRbac({
    action: RbacProtected.rbacActions.alert_delete,
  }).isAuthorized;
  const canChange = canWriteDestinations || canEditHunt;
  const waiting = alerts
    .filter((alert) => alert.pending_change)
    .map((alert) => alert.name);
  // Its row says it from here, and drops it once the review is accepted.
  if (held && waiting.includes(held.name)) setHeld(undefined);

  // Pending covers a read the browser holds back while offline.
  if (isPending) {
    return (
      <>
        <Spin />{' '}
        <p role="status" className="sr-only">
          Loading alert destinations
        </p>
      </>
    );
  }

  // Only with nothing to show: a failed refresh keeps the list and any open form.
  if (isLoadingError) {
    return (
      <GenericErrorCard
        title="Error fetching alert destinations"
        description={error?.message}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <NotificationCard
        variant="subtle"
        title="Alert destinations"
        description={`A destination is shared by name, and each hunt links to the ones it uses. This hunt notifies each enabled one when a run writes results.${
          canChange || canDelete
            ? ''
            : ' Your role can view them but not change them.'
        }`}
        action={
          canChange && (
            <CreateAlertModal
              huntName={huntName}
              disabled={Boolean(error)}
              onHeld={setHeld}
              canCreate={canWriteDestinations}
              canLink={canEditHunt}
            />
          )
        }
      />
      {error && (
        <FormNotification
          type="warning"
          title="This list couldn't be brought up to date"
          text={
            <div className="flex flex-col items-start gap-2">
              <p>{error.message}</p>
              <Button size="small" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          }
        />
      )}
      {/* Mounted before anything waits, so a held change is read out. */}
      <p role="status" className="sr-only">
        {waiting.length > 0 && reviewTitle(...waiting)}
      </p>
      {/* Until its row says so, or for good where that row is on no loaded page. */}
      {held && (
        <div>
          <p className="m-0 font-medium break-words">
            {reviewTitle(held.name)}
          </p>
          <AwaitingReviewNote detail={held.detail} review={held.review} />
        </div>
      )}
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
              <AlertCard
                alert={alert}
                huntName={huntName}
                stale={Boolean(error)}
                onHeld={setHeld}
              />
            </li>
          ))}
        </ul>
      )}
      {/* Hidden after a failure, so the next page is not asked for over and over. */}
      <div
        ref={loadMoreRef}
        className={error ? 'hidden' : 'h-4 flex justify-center'}
      >
        {isFetchingNextPage && <Spin />}
      </div>
    </div>
  );
};
