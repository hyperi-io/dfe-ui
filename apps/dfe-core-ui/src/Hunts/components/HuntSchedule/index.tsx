'use client';

import { AwaitingReviewNote } from '@/core/components/AwaitingReview';
import { Popover } from '@/core/components/Popover';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { useFetchHuntSchedule } from '@/Hunts/hooks/useFetchHuntSchedule';
import { useUpdateHuntSchedule } from '@/Hunts/hooks/useUpdateHuntSchedule';
import { IconAdjustmentsHorizontal } from '@repo/dfe-icons';
import { Alert, Button, Segmented, Spin } from 'antd';

const MODE_LABEL = {
  simple: 'Simple',
  auto_level: 'Auto leveller (beta)',
} as const;

type TMode = keyof typeof MODE_LABEL;

const MODE_OPTIONS = (Object.keys(MODE_LABEL) as TMode[]).map((value) => ({
  value,
  label: MODE_LABEL[value],
}));

const mutedStyle =
  'text-sm text-foreground-muted dark:text-dark-foreground-muted';

const SchedulePanel = () => {
  const { data, etag, isLoading, error } = useFetchHuntSchedule();
  const { mutate, isPending, error: saveError } = useUpdateHuntSchedule(etag);

  if (isLoading) {
    return <Spin />;
  }
  if (error || !data) {
    return (
      <Alert
        type="error"
        showIcon
        title="Could not read the hunt schedule"
        description={error?.message}
      />
    );
  }

  const choose = (mode: TMode) => {
    if (mode !== data.mode) mutate({ mode });
  };

  return (
    <div className="flex w-80 flex-col gap-3">
      <RbacProtected action={RbacProtected.rbacActions.governance_write}>
        <RbacProtected.Unrestricted>
          <Segmented<TMode>
            aria-label="Hunt schedule mode"
            block
            options={MODE_OPTIONS}
            value={data.mode}
            disabled={isPending || !!data.pending_mode}
            onChange={choose}
          />
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          <Segmented<TMode>
            aria-label="Hunt schedule mode"
            block
            className="w-full"
            options={MODE_OPTIONS}
            value={data.mode}
            disabled
          />
        </RbacProtected.Restricted>
      </RbacProtected>
      <p className="m-0 text-sm">
        Simple is the default: each hunt starts at a fixed time in its interval.
        The auto leveller shifts those start times so hunts don&apos;t all hit
        the database at once, and each still runs as often as before.
      </p>
      <p className={`m-0 ${mutedStyle}`}>
        The choice applies to every organisation&apos;s hunts.
      </p>
      <dl className="m-0 flex items-baseline gap-2">
        <dt className="font-medium">Load flatness:</dt>
        <dd className="m-0">
          {data.flatness == null ? (
            <span className={mutedStyle}>Not measured yet</span>
          ) : (
            <span className="tabular-nums">{data.flatness.toFixed(2)}</span>
          )}
        </dd>
      </dl>
      {data.flatness != null && (
        <p className={`m-0 ${mutedStyle}`}>
          Busiest moment over the average. 1.00 is perfectly level.
        </p>
      )}
      {data.pending_mode && (
        <Alert
          type="warning"
          showIcon
          title={`${MODE_LABEL[data.pending_mode]} is waiting for review`}
          description={
            <AwaitingReviewNote
              detail={`Hunts stay on ${MODE_LABEL[data.mode]} until a reviewer accepts it.`}
              review={data}
            />
          }
        />
      )}
      {saveError && (
        <Alert
          type="error"
          showIcon
          title="The schedule was not changed"
          description={saveError.message}
        />
      )}
    </div>
  );
};

const ScheduleTrigger = () => {
  const { data } = useFetchHuntSchedule();
  const mode = data ? `: ${MODE_LABEL[data.mode]}` : '';

  return (
    <Popover
      trigger="click"
      placement="bottom"
      title="Hunt schedule"
      content={<SchedulePanel />}
    >
      <Button icon={<IconAdjustmentsHorizontal />}>
        Schedule{mode}
        {data?.pending_mode ? ' (change in review)' : ''}
      </Button>
    </Popover>
  );
};

const UnreadableSetting = () => {
  const { data, etag } = useFetchHuntSchedule();
  const { mutate, isPending, error } = useUpdateHuntSchedule(etag);
  const { isAuthorized: canRepair } = useRbac({
    action: RbacProtected.rbacActions.governance_write,
  });

  if (!data?.mode_error) return null;

  let remedy = 'A platform administrator can repair it by saving a choice.';
  if (data.pending_mode) remedy = 'A change is waiting for review.';
  else if (canRepair) remedy = 'Save a choice to repair it.';

  return (
    <Alert
      banner
      type="warning"
      title={`The schedule setting can't be read, so hunts run on the simple schedule. ${remedy}`}
      description={
        canRepair && (
          <div className="flex flex-col items-start gap-2">
            <code className="break-words">{data.mode_error}</code>
            {error && <span>Not saved: {error.message}</span>}
            {/* The control's selected choice sends nothing, so it is saved from here. */}
            {!data.pending_mode && (
              <Button
                size="small"
                loading={isPending}
                onClick={() => mutate({ mode: data.mode })}
              >
                Save {MODE_LABEL[data.mode]}
              </Button>
            )}
          </div>
        )
      }
    />
  );
};

/** Tells every hunt reader that the stored schedule setting was not used. */
export const HuntScheduleWarning = () => (
  <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
    <RbacProtected.Unrestricted>
      <UnreadableSetting />
    </RbacProtected.Unrestricted>
  </RbacProtected>
);

/** The hunts page's view of how hunts are scheduled, and the control for it. */
export const HuntSchedule = () => (
  <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
    <RbacProtected.Unrestricted>
      <ScheduleTrigger />
    </RbacProtected.Unrestricted>
  </RbacProtected>
);
