import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { useDestinationUse } from '@/Hunts/hooks/useAllDestinations';
import { useFetchAlertDetail } from '@/Hunts/hooks/useFetchAlertDetail';
import { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
import { useUpdateAlert } from '@/Hunts/hooks/useUpdateAlert';
import { App, Button, Spin } from 'antd';
import { useState } from 'react';
import {
  CreateUpdateAlertForm,
  EditAlertCardFormData,
} from './CreateUpdateAlertForm';

export const UpdateAlertForm = ({
  onSaved,
  onCancel,
  onTyped,
  onBusy,
  alert,
  huntName,
}: {
  onSaved: () => void;
  onCancel: () => void;
  onTyped: () => void;
  /** A save is running, or has ended. */
  onBusy: (busy: boolean) => void;
  alert: TAlertListResponseItem;
  huntName: string;
}) => {
  const { notification, modal } = App.useApp();
  // The read answers the URL as the engine's mask, which written back keeps it.
  const stored = useFetchAlertDetail({ name: alert.name });
  const [openedAt] = useState(() => Date.now());
  const {
    use,
    checking,
    error: useError,
  } = useDestinationUse({
    name: alert.name,
    huntName,
    since: openedAt,
    enabled: true,
  });
  const {
    mutate: updateAlert,
    isPending,
    error,
  } = useUpdateAlert({
    name: alert.name,
    onSuccess: () => {
      notification.success({
        title: `Destination ${alert.name} saved`,
        placement: 'bottomLeft',
      });
      onSaved();
    },
  });

  if (stored.isLoading || (!use && checking)) {
    return (
      <>
        <Spin />
        <p role="status" className="sr-only">
          Loading the destination
        </p>
      </>
    );
  }
  const mask = stored.data?.url;
  if (mask === undefined || !use) {
    return (
      <>
        <ApiErrorNotification error={stored.error ?? useError} />
        <Button onClick={onCancel}>Cancel</Button>
      </>
    );
  }

  const hunts = use.adding ? [...use.hunts, huntName] : use.hunts;

  const handleFinish = (values: EditAlertCardFormData) => {
    const save = () => {
      onBusy(true);
      updateAlert(
        { ...values, url: values.url || mask },
        { onSettled: () => onBusy(false) },
      );
    };
    if (!hunts.some((hunt) => hunt !== huntName)) {
      save();
      return;
    }
    const action = alert.enabled && !values.enabled ? 'Disable' : 'Save';
    const count = hunts.length === 1 ? '1 hunt' : `${hunts.length} hunts`;
    modal.confirm({
      title: `${action} ${alert.name} for ${count}?`,
      content: (
        <p className="break-words">
          The change reaches every hunt that uses it: {hunts.join(', ')}.
        </p>
      ),
      okText: action,
      onOk: save,
    });
  };

  return (
    <CreateUpdateAlertForm
      onFinish={handleFinish}
      onCancel={onCancel}
      onTyped={onTyped}
      initialValues={{
        name: alert.name,
        url: '',
        description: alert.description,
        enabled: alert.enabled,
      }}
      isPending={isPending}
      error={error}
    />
  );
};
