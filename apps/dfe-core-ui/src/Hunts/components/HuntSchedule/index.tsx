'use client';

import { AwaitingReviewNote } from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { isChangeUnconfirmed } from '@/core/config/api/client';
import type { ReviewFields } from '@/core/config/api/client.types';
import { useFetchHuntSchedule } from '@/Hunts/hooks/useFetchHuntSchedule';
import { useUpdateHuntSchedule } from '@/Hunts/hooks/useUpdateHuntSchedule';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { IconAdjustmentsHorizontal } from '@repo/dfe-icons';
import { Alert, Button, Segmented, Spin } from 'antd';
import { useState } from 'react';

const MODE_LABEL = {
  simple: 'Simple',
  auto_level: 'Auto leveller',
} as const;

type TMode = keyof typeof MODE_LABEL;

const MODE_OPTIONS = (Object.keys(MODE_LABEL) as TMode[]).map((value) => ({
  value,
  label: MODE_LABEL[value],
}));

const saveFailedTitle = (error: Error) =>
  isChangeUnconfirmed(error)
    ? 'The schedule may not have changed'
    : 'The schedule was not changed';

const mutedStyle =
  'text-sm text-foreground-muted dark:text-dark-foreground-muted';

/** The review link, and the branch beside it where there is a link too. */
const ReviewRoute = ({
  review,
  detail,
}: {
  review: ReviewFields;
  detail?: string;
}) => (
  <AwaitingReviewNote detail={detail} review={review}>
    {review.pr_url && review.review_branch && (
      <p className="m-0 break-all">Review branch: {review.review_branch}</p>
    )}
  </AwaitingReviewNote>
);

/** The engine's fault in the words of the screen. Its own text stays under Details. */
const plainFault = (fault: string) => {
  const name = /schedule_mode '([^']*)'/.exec(fault)?.[1];
  return name === undefined
    ? "The settings file isn't written in a way the engine can read."
    : `The settings file asks for a schedule called '${name}', which doesn't exist.`;
};

/** What waits for review and where, in the dialog and on the page. */
const HeldChange = ({
  held,
  mode,
  review,
  banner,
}: {
  held: TMode;
  mode: TMode;
  review: ReviewFields;
  banner?: boolean;
}) => (
  <Alert
    banner={banner}
    type="warning"
    showIcon
    title={`Saving ${MODE_LABEL[held]} is waiting for review`}
    description={
      <ReviewRoute
        detail={`Hunts stay on ${MODE_LABEL[mode]} until a reviewer accepts it.`}
        review={review}
      />
    }
  />
);

const ScheduleReadError = ({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) => (
  <ReadErrorNotice
    title="Could not read the hunt schedule"
    error={error}
    onRetry={onRetry}
  />
);

const useCanChange = () =>
  useRbac({ action: RbacProtected.rbacActions.governance_write }).isAuthorized;

const SchedulePanel = ({
  write,
}: {
  write: ReturnType<typeof useUpdateHuntSchedule>;
}) => {
  const { data, etag, isLoading, error, refetch } = useFetchHuntSchedule();
  const { mutate, isPending, error: saveError } = write;
  const canChange = useCanChange();

  if (isLoading) {
    return <Spin />;
  }
  const readError = error && (
    <ScheduleReadError error={error} onRetry={() => void refetch()} />
  );
  if (!data) {
    return readError;
  }
  // Saving needs the revision returned by the read.
  const noRevision = canChange && !etag;

  const choose = (mode: TMode) => {
    if (mode !== data.mode) mutate({ mode });
  };

  return (
    <div className="flex flex-col gap-3">
      {readError}
      {canChange && !noRevision && !data.pending_mode ? (
        <>
          <Segmented<TMode>
            aria-label="Hunt schedule mode"
            block
            options={MODE_OPTIONS}
            value={data.mode}
            disabled={isPending || !!error}
            onChange={choose}
          />
          <p className={`m-0 ${mutedStyle}`}>
            Your choice saves as soon as you pick it. The hunt runner uses it
            from its next tick, or once reviewed where changes need review.
          </p>
        </>
      ) : (
        // A greyed switch is hard to read, and what is in use is the point.
        <p className="m-0">
          Current schedule: <strong>{MODE_LABEL[data.mode]}</strong>
        </p>
      )}
      {noRevision && (
        <p className={`m-0 ${mutedStyle}`}>
          It can&apos;t be changed here, as the browser was given no revision of
          the setting to save against.
        </p>
      )}
      {!canChange && (
        <p className={`m-0 ${mutedStyle}`}>
          Only a platform administrator can change this.
        </p>
      )}
      <p className="m-0 text-sm">
        Simple is the default: each hunt starts at a fixed time in its interval.
        The auto leveller shifts those start times so hunts don&apos;t all hit
        the database at once, and each still runs as often as before.
      </p>
      <p className={`m-0 ${mutedStyle}`}>
        The schedule applies to every organisation&apos;s hunts.
      </p>
      {data.flatness != null && (
        <div>
          <dl className="m-0 flex items-baseline gap-2">
            <dt className="font-medium">How evenly hunts are spread:</dt>
            <dd className="m-0 tabular-nums">{data.flatness.toFixed(2)}</dd>
          </dl>
          <p className={`m-0 ${mutedStyle}`}>
            1.00 is perfectly even. The higher it is, the more hunts start
            together.
          </p>
        </div>
      )}
      {data.pending_mode && (
        <HeldChange held={data.pending_mode} mode={data.mode} review={data} />
      )}
      {saveError && (
        <Alert
          type="error"
          showIcon
          title={saveFailedTitle(saveError)}
          description={saveError.message}
        />
      )}
    </div>
  );
};

const ScheduleTrigger = () => {
  const { data, etag } = useFetchHuntSchedule();
  // Held above the dialog, which stays open until the write answers.
  const write = useUpdateHuntSchedule(etag);
  const { isPending, reset } = write;
  const [open, setOpen] = useState(false);
  const mode = data ? `: ${MODE_LABEL[data.mode]}` : '';

  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-expanded={open}
        // A long label wraps on a narrow screen and keeps both of its halves.
        className="h-auto! min-h-8 max-w-full whitespace-normal! py-1"
        icon={<IconAdjustmentsHorizontal />}
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        Schedule{mode}
        {data?.pending_mode ? ' (change in review)' : ''}
      </Button>
      <Modal
        title="Hunt schedule"
        open={open}
        onCancel={() => setOpen(false)}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={
          <Button disabled={isPending} onClick={() => setOpen(false)}>
            Close
          </Button>
        }
        width={440}
        destroyOnHidden
      >
        <SchedulePanel write={write} />
      </Modal>
    </>
  );
};

const ScheduleBanner = () => {
  const { data, etag, error: readError, refetch } = useFetchHuntSchedule();
  const { mutate, isPending, error, reset } = useUpdateHuntSchedule(etag);
  const canRepair = useCanChange();
  const unread = readError && (
    <ScheduleReadError error={readError} onRetry={() => void refetch()} />
  );

  if (!data) return unread;
  if (!data.mode_error) {
    return (
      <>
        {unread}
        {/* A rejected repair stays on screen after its fault clears, until closed. */}
        {error && (
          <Alert
            banner
            type="error"
            showIcon
            closable={{ onClose: reset }}
            title={saveFailedTitle(error)}
            description={error.message}
          />
        )}
        {data.pending_mode && (
          <HeldChange
            banner
            held={data.pending_mode}
            mode={data.mode}
            review={data}
          />
        )}
      </>
    );
  }

  let remedy = 'A platform administrator can repair it by saving a choice.';
  if (data.pending_mode) {
    remedy = `Saving ${MODE_LABEL[data.pending_mode]} is waiting for review.`;
  } else if (canRepair && etag) {
    remedy = 'Save a choice to repair it.';
  } else if (canRepair) {
    remedy = "It can't be saved from here, as no revision of it was given.";
  }

  const running =
    data.mode === 'simple' ? 'the simple schedule' : 'the auto leveller';

  return (
    <>
      {unread}
      <Alert
        banner
        type="warning"
        title={`The schedule setting can't be read, so hunts run on ${running}. ${remedy}`}
        description={
          (canRepair || data.pending_mode) && (
            <div className="flex flex-col items-start gap-2">
              {data.pending_mode && <ReviewRoute review={data} />}
              {canRepair && (
                <>
                  <p className="m-0">{plainFault(data.mode_error)}</p>
                  <details>
                    <summary className="cursor-pointer">Details</summary>
                    <code className="break-words">{data.mode_error}</code>
                  </details>
                </>
              )}
              {error && (
                <span>
                  {isChangeUnconfirmed(error)
                    ? 'May not be saved'
                    : 'Not saved'}
                  : {error.message}
                </span>
              )}
              {/* The control's selected choice sends nothing, so it is saved from here. */}
              {canRepair && etag && !data.pending_mode && (
                <Button
                  size="small"
                  loading={isPending}
                  disabled={!!readError}
                  onClick={() => mutate({ mode: data.mode })}
                >
                  Save {MODE_LABEL[data.mode]}
                </Button>
              )}
            </div>
          )
        }
      />
    </>
  );
};

/** Tells every hunt reader that a change waits, or that the setting was not used. */
export const HuntScheduleWarning = () => (
  <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
    <RbacProtected.Unrestricted>
      <ScheduleBanner />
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
