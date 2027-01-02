import {
  AwaitingReviewNote,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { EmptyDetail } from '@/core/components/EmptyDetail';
import { FormNotification } from '@/core/components/FormNotification';
import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { useFetchInfiniteFilteredAlerts } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts';
import type { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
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
  const [held, setHeld] = useState<TDestinationHeld & { at: number }>();
  const [adding, setAdding] = useState(false);
  // The row being edited, kept where a later read no longer lists it.
  const [editing, setEditing] = useState<TAlertListResponseItem>();
  const {
    data: { items: alerts },
    dataUpdatedAt,
    hasNextPage,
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
  // Its row says it from here, and a later read without the wait settles it.
  const row = held && alerts.find((alert) => alert.name === held.name);
  const settled =
    held && dataUpdatedAt > held.at && (row ? true : !hasNextPage);
  const removal = held && !row && held.detail !== REVIEW_DETAIL.alertAdd;
  if (held && (waiting.includes(held.name) || (settled && (row || removal)))) {
    setHeld(undefined);
  }
  const onHeld = (next: TDestinationHeld) =>
    setHeld({ ...next, at: Date.now() });
  const rows =
    editing && !alerts.some((alert) => alert.name === editing.name)
      ? [...alerts, editing]
      : alerts;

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
          // An open dialog keeps what is typed when the role loses the right.
          (canChange || adding) && (
            <CreateAlertModal
              open={adding}
              onOpenChange={setAdding}
              huntName={huntName}
              disabled={Boolean(error)}
              onHeld={onHeld}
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
      {rows.length === 0 && (
        <EmptyDetail
          title="No destinations"
          description="No destination is set for this hunt"
        />
      )}
      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map((alert) => (
            <li key={alert.name}>
              <AlertCard
                alert={alert}
                huntName={huntName}
                stale={Boolean(error)}
                onHeld={onHeld}
                onEditing={setEditing}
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
