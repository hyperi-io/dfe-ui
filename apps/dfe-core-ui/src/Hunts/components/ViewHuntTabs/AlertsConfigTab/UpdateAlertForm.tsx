import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { FormNotification } from '@/core/components/FormNotification';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { useDestinationUse } from '@/Hunts/hooks/useAllDestinations';
import { useFetchAlertDetail } from '@/Hunts/hooks/useFetchAlertDetail';
import { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
import { useUpdateAlert } from '@/Hunts/hooks/useUpdateAlert';
import { App, Button, Spin } from 'antd';
import { isEqual } from 'lodash';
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
  /** A save or the check before it is running, or has ended. */
  onBusy: (busy: boolean) => void;
  alert: TAlertListResponseItem;
  huntName: string;
}) => {
  const { notification, modal } = App.useApp();
  // The read answers the URL as the engine's mask, which written back keeps it.
  const stored = useFetchAlertDetail({ name: alert.name });
  const [openedAt] = useState(() => Date.now());
  const canWrite = useRbac({
    action: RbacProtected.rbacActions.alert_write,
  }).isAuthorized;
  const {
    use,
    error: useError,
    refetch: checkUse,
  } = useDestinationUse({
    name: alert.name,
    huntName,
    since: openedAt,
    enabled: true,
  });
  // What the form opened with, to tell whether someone else has changed it since.
  const [opened, setOpened] =
    useState<Pick<NonNullable<typeof use>, 'description' | 'enabled'>>();
  const [changed, setChanged] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (!opened && use) {
    setOpened({ description: use.description, enabled: use.enabled });
  }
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

  const mask = stored.data?.url;
  const readError = stored.error ?? useError;
  // Once open the form stays up, so a later read can't take what is typed.
  if (mask === undefined || !opened) {
    if (readError) {
      return (
        <>
          <ApiErrorNotification error={readError} />
          <Button onClick={onCancel}>Cancel</Button>
        </>
      );
    }
    return (
      <>
        <Spin />
        <p role="status" className="sr-only">
          Loading the destination
        </p>
      </>
    );
  }

  const handleFinish = async (values: EditAlertCardFormData) => {
    setConfirming(true);
    onBusy(true);
    const latest = await checkUse();
    setConfirming(false);
    onBusy(false);
    // A failed check shows its own error.
    if (latest.error || !latest.data) return;
    const { description, enabled, adding } = latest.data;
    if (!isEqual({ description, enabled }, opened)) {
      setChanged(true);
      return;
    }
    const hunts = adding ? [...latest.data.hunts, huntName] : latest.data.hunts;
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
    const action = enabled && !values.enabled ? 'Disable' : 'Save';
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
    <>
      {changed && (
        <FormNotification
          type="error"
          title="This destination changed while the form was open"
          text="Nothing was saved. Close the form and open it again to see it as it is now."
        />
      )}
      {!canWrite && (
        <FormNotification
          type="error"
          text="Your role can no longer change destinations."
        />
      )}
      {readError && (
        <div className="flex flex-col items-start gap-2">
          <ApiErrorNotification error={readError} />
          <Button
            onClick={() => {
              void stored.refetch();
              void checkUse();
            }}
          >
            Try again
          </Button>
        </div>
      )}
      <CreateUpdateAlertForm
        onFinish={(values) => void handleFinish(values)}
        onCancel={onCancel}
        onTyped={onTyped}
        initialValues={{ name: alert.name, url: '', ...opened }}
        isPending={isPending || confirming}
        blocked={!canWrite || changed || Boolean(readError)}
        error={error}
      />
    </>
  );
};
