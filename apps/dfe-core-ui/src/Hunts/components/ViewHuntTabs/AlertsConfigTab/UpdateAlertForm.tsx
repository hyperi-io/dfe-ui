import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { useFetchAlertDetail } from '@/Hunts/hooks/useFetchAlertDetail';
import { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
import { useUpdateAlert } from '@/Hunts/hooks/useUpdateAlert';
import { App, Button, Spin } from 'antd';
import {
  CreateUpdateAlertForm,
  EditAlertCardFormData,
} from './CreateUpdateAlertForm';

export const UpdateAlertForm = ({
  onDone,
  alert,
  huntName,
}: {
  /** Saved or cancelled. */
  onDone: () => void;
  alert: TAlertListResponseItem;
  huntName: string;
}) => {
  const { notification, modal } = App.useApp();
  // The read answers the URL as the engine's mask, which written back keeps it.
  const stored = useFetchAlertDetail({ name: alert.name });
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
      onDone();
    },
  });

  if (stored.isLoading) {
    return <Spin />;
  }
  const mask = stored.data?.url;
  if (mask === undefined) {
    return (
      <>
        <ApiErrorNotification error={stored.error} />
        <Button onClick={onDone}>Cancel</Button>
      </>
    );
  }

  const hunts = alert.hunts ?? [];

  const handleFinish = (values: EditAlertCardFormData) => {
    const save = () => updateAlert({ ...values, url: values.url || mask });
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
      onCancel={onDone}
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
