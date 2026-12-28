import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { useAllDestinations } from '@/Hunts/hooks/useAllDestinations';
import { useCreateAlert } from '@/Hunts/hooks/useCreateAlert';
import { useLinkDestination } from '@/Hunts/hooks/useLinkDestination';
import { usePreventNavigate } from '@/core/hooks/usePreventNavigate';
import { App, Button, Radio, Select, Spin } from 'antd';
import { useState } from 'react';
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
};

const NewDestination = ({
  huntName,
  onDone,
  onCancel,
  onBusy,
  onTyped,
}: TAddProps & { onTyped: () => void }) => {
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useCreateAlert();

  const onFinish = (values: EditAlertCardFormData) => {
    onBusy(true);
    mutate(
      { ...values, hunt_name: huntName },
      {
        onSuccess: (data) => {
          // A held link says so on the destination's own row.
          if (!awaitsReview(data)) {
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
}: TAddProps & { names: string[] }) => {
  const [chosen, setChosen] = useState<string>();
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useLinkDestination();

  const link = () => {
    if (!chosen) return;
    onBusy(true);
    mutate(
      { hunt: huntName, destination: chosen },
      {
        onSuccess: (data) => {
          if (!awaitsReview(data)) {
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
        value={chosen}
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
          disabled={isPending || !chosen}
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
  listed,
  canCreate,
  canLink,
  busy,
  onTyped,
  onLeave,
  ...form
}: TAddProps & {
  listed: string[];
  canCreate: boolean;
  canLink: boolean;
  busy: boolean;
  onTyped: () => void;
  /** Runs *then*, once the user agrees to lose what they typed. */
  onLeave: (then: () => void) => void;
}) => {
  const [shown, setShown] = useState<TMode>();
  const all = useAllDestinations({ enabled: canLink });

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
  // `listed` adds the waiting ones, and the loaded pages alone are not all of them.
  const names = (all.data ?? [])
    .filter((alert) => !alert.hunts?.includes(form.huntName))
    .map((alert) => alert.name)
    .filter((name) => !listed.includes(name));
  // With nothing to choose from, only a role that can't make one is offered the list.
  const offerExisting = canLink && (names.length > 0 || !canCreate);
  const mode: TMode = shown ?? (offerExisting ? 'existing' : 'new');
  if (shown === undefined) setShown(mode);

  return (
    <div className="flex flex-col gap-4 w-full">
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
        all.data && <ExistingDestination {...form} names={names} />
      ) : (
        <NewDestination {...form} onTyped={onTyped} />
      )}
    </div>
  );
};

export const CreateAlertModal = ({
  huntName,
  listed,
  canCreate,
  canLink,
}: {
  huntName: string;
  /** The destinations already on the hunt's list. */
  listed: string[];
  canCreate: boolean;
  canLink: boolean;
}) => {
  const [open, setOpen] = useState(false);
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
    if (!busy) leave(() => setOpen(false));
  };

  return (
    <>
      <Button type="primary" onClick={() => setOpen(true)}>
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
          listed={listed}
          canCreate={canCreate}
          canLink={canLink}
          busy={busy}
          onBusy={setBusy}
          onTyped={() => setTyped(true)}
          onLeave={leave}
          onCancel={cancel}
          onDone={() => {
            setTyped(false);
            setOpen(false);
          }}
        />
      </Modal>
    </>
  );
};
