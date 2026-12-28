import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { useAllDestinations } from '@/Hunts/hooks/useAllDestinations';
import { useCreateAlert } from '@/Hunts/hooks/useCreateAlert';
import { useLinkDestination } from '@/Hunts/hooks/useLinkDestination';
import { App, Button, Radio, Select, Spin } from 'antd';
import { useState } from 'react';
import {
  CreateUpdateAlertForm,
  EditAlertCardFormData,
} from './CreateUpdateAlertForm';

type TMode = 'existing' | 'new';

const NewDestination = ({
  huntName,
  onDone,
}: {
  huntName: string;
  onDone: () => void;
}) => {
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useCreateAlert();

  const onFinish = (values: EditAlertCardFormData) => {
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
      },
    );
  };

  return (
    <CreateUpdateAlertForm
      onFinish={onFinish}
      onCancel={onDone}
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
}: {
  huntName: string;
  names: string[];
  onDone: () => void;
}) => {
  const [chosen, setChosen] = useState<string>();
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useLinkDestination();

  const link = () => {
    if (!chosen) return;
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
        <Button disabled={isPending} onClick={onDone}>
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
  huntName,
  listed,
  canCreate,
  canLink,
  onDone,
}: {
  huntName: string;
  listed: string[];
  canCreate: boolean;
  canLink: boolean;
  onDone: () => void;
}) => {
  const [picked, setPicked] = useState<TMode>();
  const all = useAllDestinations({ enabled: canLink });

  if (all.isLoading) {
    return <Spin />;
  }
  const names = (all.data ?? [])
    .map((alert) => alert.name)
    .filter((name) => !listed.includes(name));
  // With nothing to choose from, only a role that can't make one is offered the list.
  const offerExisting = canLink && (names.length > 0 || !canCreate);
  const mode: TMode = offerExisting ? (picked ?? 'existing') : 'new';

  return (
    <div className="flex flex-col gap-4 w-full">
      <ApiErrorNotification error={all.error} />
      {canCreate && offerExisting && (
        <Radio.Group
          aria-label="How to add it"
          value={mode}
          onChange={(event) => setPicked(event.target.value as TMode)}
          options={[
            { value: 'existing', label: 'Use an existing destination' },
            { value: 'new', label: 'Make a new one' },
          ]}
        />
      )}
      {mode === 'existing' ? (
        <ExistingDestination
          huntName={huntName}
          names={names}
          onDone={onDone}
        />
      ) : (
        <NewDestination huntName={huntName} onDone={onDone} />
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

  return (
    <>
      <Button type="primary" onClick={() => setOpen(true)}>
        Add destination
      </Button>
      <Modal
        destroyOnHidden
        title="Add alert destination"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
      >
        <AddDestination
          huntName={huntName}
          listed={listed}
          canCreate={canCreate}
          canLink={canLink}
          onDone={() => setOpen(false)}
        />
      </Modal>
    </>
  );
};
