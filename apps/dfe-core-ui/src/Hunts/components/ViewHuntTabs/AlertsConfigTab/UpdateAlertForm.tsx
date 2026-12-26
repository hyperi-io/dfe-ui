import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { useFetchAlertDetail } from '@/Hunts/hooks/useFetchAlertDetail';
import { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
import { useUpdateAlert } from '@/Hunts/hooks/useUpdateAlert';
import { App, Spin } from 'antd';
import {
  CreateUpdateAlertForm,
  EditAlertCardFormData,
} from './CreateUpdateAlertForm';

export const UpdateAlertForm = ({
  onSaved,
  alert,
}: {
  onSaved?: () => void;
  alert: TAlertListResponseItem;
}) => {
  const { notification } = App.useApp();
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
      onSaved?.();
    },
  });

  if (stored.isLoading) {
    return <Spin />;
  }
  const mask = stored.data?.url;
  if (mask === undefined) {
    return <ApiErrorNotification error={stored.error} />;
  }

  const handleFinish = (values: EditAlertCardFormData) => {
    updateAlert({ ...values, url: values.url || mask });
  };

  return (
    <CreateUpdateAlertForm
      onFinish={handleFinish}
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
