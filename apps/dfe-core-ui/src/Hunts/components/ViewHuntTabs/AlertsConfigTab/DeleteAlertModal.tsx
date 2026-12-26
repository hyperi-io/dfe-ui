import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Tooltip } from '@/core/components/Tooltip';
import { useDeleteAlert } from '@/Hunts/hooks/useDeleteAlert';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

export const DeleteAlertModal = ({ name }: { name: string }) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useDeleteAlert({
    onSuccess: () => {
      setOpen(false);
      notification.success({
        title: `Destination ${name} deleted`,
        placement: 'bottomLeft',
      });
    },
    // The dialog shows the refusal itself.
    onError: () => undefined,
  });

  return (
    <RbacProtected action={RbacProtected.rbacActions.alert_delete}>
      <RbacProtected.Unrestricted>
        <Tooltip destroyOnHidden title={`Delete ${name}`}>
          <Button
            type="default"
            shape="circle"
            size="small"
            className="hover:border-error hover:text-error"
            aria-label={`Delete ${name}`}
            icon={<IconTrash />}
            onClick={() => setOpen(true)}
          />
        </Tooltip>
        <Modal
          title={`Delete ${name}`}
          open={open}
          onCancel={() => setOpen(false)}
          footer={
            <>
              <Button
                type="default"
                disabled={isPending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                danger
                loading={isPending}
                disabled={isPending}
                onClick={() => mutate(name)}
              >
                Delete
              </Button>
            </>
          }
        >
          <p>
            Are you sure you want to delete this destination? Every hunt that
            notifies it stops doing so straight away.
          </p>
          <ApiErrorNotification error={error} />
        </Modal>
      </RbacProtected.Unrestricted>
    </RbacProtected>
  );
};
