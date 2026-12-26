import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { useCreateAlert } from '@/Hunts/hooks/useCreateAlert';
import { App, Button } from 'antd';
import { useState } from 'react';
import {
  CreateUpdateAlertForm,
  EditAlertCardFormData,
} from './CreateUpdateAlertForm';

/** Mounted only while the dialog is open, so a refusal is gone on the next open. */
const CreateAlert = ({
  huntName,
  onSaved,
}: {
  huntName: string;
  onSaved: () => void;
}) => {
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useCreateAlert();

  const onFinish = (values: EditAlertCardFormData) => {
    mutate(
      { ...values, hunt_name: huntName },
      {
        onSuccess: (data) => {
          if (awaitsReview(data)) {
            announceAwaitingReview(notification, reviewTitle(values.name), {
              detail: REVIEW_DETAIL.alertAdd,
              review: data,
            });
          } else {
            notification.success({
              title: `Destination ${values.name} added`,
              placement: 'bottomLeft',
            });
          }
          onSaved();
        },
      },
    );
  };

  return (
    <CreateUpdateAlertForm
      onFinish={onFinish}
      isPending={isPending}
      error={error}
      buttonLabel="Add destination"
    />
  );
};

export const CreateAlertModal = ({ huntName }: { huntName: string }) => {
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
        <CreateAlert huntName={huntName} onSaved={() => setOpen(false)} />
      </Modal>
    </>
  );
};
