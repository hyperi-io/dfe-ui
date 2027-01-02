import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { awaitsReview, REVIEW_DETAIL } from '@/core/components/AwaitingReview';
import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { useAllDestinations } from '@/Hunts/hooks/useAllDestinations';
import { useCreateAlert } from '@/Hunts/hooks/useCreateAlert';
import { useLinkDestination } from '@/Hunts/hooks/useLinkDestination';
import { usePreventNavigate } from '@/core/hooks/usePreventNavigate';
import { App, Button, Radio, Select, Spin } from 'antd';
import { useState } from 'react';
import type { TDestinationHeld } from '.';
import {
  CreateUpdateAlertForm,
  EditAlertCardFormData,
} from './CreateUpdateAlertForm';

type TMode = 'existing' | 'new';

type TAddProps = {
  huntName: string;
  onDone: () => void;
  onCancel: () => void;
  /** A write is running, or has ended. */
  onBusy: (busy: boolean) => void;
  onHeld: (held: TDestinationHeld) => void;
};

const NewDestination = ({
  huntName,
  onDone,
  onCancel,
  onBusy,
  onHeld,
  onTyped,
  blocked,
}: TAddProps & { onTyped: () => void; blocked: boolean }) => {
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useCreateAlert();

  const onFinish = (values: EditAlertCardFormData) => {
    onBusy(true);
    mutate(
      { ...values, hunt_name: huntName },
      {
        onSuccess: (data) => {
          if (awaitsReview(data)) {
            const detail = REVIEW_DETAIL.alertAdd;
            onHeld({ name: values.name, detail, review: data });
          } else {
            notification.success({
              title: `Destination ${values.name} added`,
              placement: 'bottomLeft',
            });
          }
          onDone();
        },
        onSettled: () => onBusy(false),
      },
    );
  };

  return (
    <CreateUpdateAlertForm
      onFinish={onFinish}
      onCancel={onCancel}
      onTyped={onTyped}
      isPending={isPending}
      error={error}
      blocked={blocked}
      buttonLabel="Add destination"
    />
  );
};

const ExistingDestination = ({
  huntName,
  names,
  onDone,
  onCancel,
  onBusy,
  onHeld,
  stale,
}: TAddProps & {
  names: string[];
  /** Nothing may be linked as things stand. */
  stale: boolean;
}) => {
  const [picked, setChosen] = useState<string>();
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useLinkDestination();
  // One linked or deleted since it was picked is no longer offered.
  const chosen =
    picked && (isPending || names.includes(picked)) ? picked : undefined;

  const link = () => {
    if (!chosen) return;
    onBusy(true);
    mutate(
      { hunt: huntName, destination: chosen },
      {
        onSuccess: (data) => {
          if (data && awaitsReview(data)) {
            const detail = REVIEW_DETAIL.alertAdd;
            onHeld({ name: chosen, detail, review: data });
          } else {
            notification.success({
              title: `Destination ${chosen} added`,
              placement: 'bottomLeft',
            });
          }
          onDone();
        },
        onSettled: () => onBusy(false),
      },
    );
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      <label htmlFor="alert-existing">Destination</label>
      <Select
        id="alert-existing"
        className="w-full"
        showSearch
        placeholder="Choose a destination"
        value={chosen ?? null}
        disabled={isPending || stale}
        onChange={setChosen}
        options={names.map((name) => ({ value: name, label: name }))}
        notFoundContent="No other destination to add."
      />
      <p className="m-0 text-foreground-muted dark:text-dark-foreground-muted">
        Its settings are shared with every hunt that uses it.
      </p>
      <ApiErrorNotification error={error} />
      <div className="flex justify-end gap-2">
        <Button disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="primary"
          loading={isPending}
          disabled={isPending || stale || !chosen}
          onClick={link}
        >
          Add to this hunt
        </Button>
      </div>
    </div>
  );
};

/** Mounted only while the dialog is open, so a refusal is gone on the next open. */
const AddDestination = ({
  canCreate,
  canLink,
  busy,
  onTyped,
  onLeave,
  ...form
}: TAddProps & {
  canCreate: boolean;
  canLink: boolean;
  busy: boolean;
  onTyped: () => void;
  /** Runs *then*, once the user agrees to lose what they typed. */
  onLeave: (then: () => void) => void;
}) => {
  const [shown, setShown] = useState<TMode>();
  const huntName = form.huntName;
  const all = useAllDestinations({ huntName, enabled: canLink });

  // Only before the form is up: a later read must not take it away.
  if (shown === undefined && all.isLoading) {
    return (
      <>
        <Spin />
        <p role="status" className="sr-only">
          Loading destinations
        </p>
      </>
    );
  }
  const names = all.data ?? [];
  // With nothing to choose from, only a role that can't make one is offered the list.
  const offerExisting = canLink && (names.length > 0 || !canCreate);
  const mode: TMode = shown ?? (offerExisting ? 'existing' : 'new');
  if (shown === undefined) setShown(mode);
  // A role can change under an open dialog, which keeps what is typed.
  const refused = mode === 'new' ? !canCreate : !canLink;

  return (
    <div className="flex flex-col gap-4 w-full">
      {refused && (
        <FormNotification
          type="error"
          text="Your role can no longer add this destination."
        />
      )}
      {all.error && (
        <div className="flex flex-col items-start gap-2">
          <ApiErrorNotification error={all.error} />
          <Button onClick={() => void all.refetch()}>Try again</Button>
        </div>
      )}
      {canCreate && (offerExisting || mode === 'existing') && (
        <Radio.Group
          aria-label="How to add it"
          value={mode}
          disabled={busy}
          onChange={(event) =>
            onLeave(() => setShown(event.target.value as TMode))
          }
          options={[
            { value: 'existing', label: 'Use an existing destination' },
            { value: 'new', label: 'Make a new one' },
          ]}
        />
      )}
      {mode === 'existing' ? (
        all.data && (
          <ExistingDestination
            {...form}
            names={names}
            stale={Boolean(all.error) || refused}
          />
        )
      ) : (
        <NewDestination {...form} onTyped={onTyped} blocked={refused} />
      )}
    </div>
  );
};

export const CreateAlertModal = ({
  huntName,
  disabled,
  onHeld,
  canCreate,
  canLink,
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  huntName: string;
  disabled: boolean;
  onHeld: (held: TDestinationHeld) => void;
  canCreate: boolean;
  canLink: boolean;
}) => {
  const [typed, setTyped] = useState(false);
  const [busy, setBusy] = useState(false);
  const { confirmLeave } = usePreventNavigate({
    enabled: typed,
    blockBrowserBack: false,
    modal: {},
  });
  const leave = (then: () => void) =>
    confirmLeave(() => {
      setTyped(false);
      then();
    });
  // A running write holds the dialog open, so its result is seen.
  const cancel = () => {
    if (!busy) leave(() => onOpenChange(false));
  };

  return (
    <>
      <Button
        type="primary"
        disabled={disabled}
        onClick={() => onOpenChange(true)}
      >
        Add destination
      </Button>
      <Modal
        destroyOnHidden
        title="Add alert destination"
        open={open}
        closable={{ disabled: busy }}
        onCancel={cancel}
        footer={null}
      >
        <AddDestination
          huntName={huntName}
          onHeld={onHeld}
          canCreate={canCreate}
          canLink={canLink}
          busy={busy}
          onBusy={setBusy}
          onTyped={() => setTyped(true)}
          onLeave={leave}
          onCancel={cancel}
          onDone={() => {
            setTyped(false);
            onOpenChange(false);
          }}
        />
      </Modal>
    </>
  );
};
