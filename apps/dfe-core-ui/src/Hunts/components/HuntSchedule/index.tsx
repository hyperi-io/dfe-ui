'use client';

import { AwaitingReviewNote } from '@/core/components/AwaitingReview';
import { Popover } from '@/core/components/Popover';
import { RbacProtected } from '@/core/components/RbacProtected';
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
        The auto leveller moves when each hunt starts within its interval to
        spread the load on ClickHouse, and never changes how often it runs.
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
      placement="bottomRight"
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

/** The hunts page's view of how hunts are scheduled, and the control for it. */
export const HuntSchedule = () => (
  <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
    <RbacProtected.Unrestricted>
      <ScheduleTrigger />
    </RbacProtected.Unrestricted>
  </RbacProtected>
);
