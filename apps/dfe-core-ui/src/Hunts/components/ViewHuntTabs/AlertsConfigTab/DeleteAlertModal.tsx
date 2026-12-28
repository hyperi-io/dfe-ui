import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useDestinationUse } from '@/Hunts/hooks/useAllDestinations';
import { useDeleteAlert } from '@/Hunts/hooks/useDeleteAlert';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

const usedBy = (
  { hunts, adding }: { hunts: string[]; adding: boolean },
  huntName: string,
  enabled: boolean,
) => {
  const waiting = adding
    ? ` A change waiting for review adds it to ${huntName}.`
    : '';
  if (hunts.length === 0) {
    return adding ? `No hunt notifies it yet.${waiting}` : 'No hunt uses it.';
  }
  const one = hunts.length === 1;
  const count = one ? '1 hunt uses' : `${hunts.length} hunts use`;
  const stops = enabled
    ? ` Notifications from ${one ? 'that hunt' : 'those hunts'} to it stop straight away.`
    : '';
  return `${count} it: ${hunts.join(', ')}.${stops}${waiting}`;
};

export const DeleteAlertModal = ({
  name,
  huntName,
  enabled,
}: {
  name: string;
  huntName: string;
  enabled: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(0);
  const {
    use,
    checking,
    error: useError,
  } = useDestinationUse({ name, huntName, since: openedAt, enabled: open });
  const { notification } = App.useApp();
  const { mutate, isPending, error, reset } = useDeleteAlert({
    onSuccess: (data) => {
      setOpen(false);
      // Where the hunts' change is held, the destination's own row says so.
      if (awaitsReview(data)) return;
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
        <Button
          size="small"
          className="hover:border-error hover:text-error"
          aria-label={`Delete everywhere: ${name}`}
          icon={<IconTrash />}
          onClick={() => {
            reset();
            setOpenedAt(Date.now());
            setOpen(true);
          }}
        >
          Delete everywhere
        </Button>
        <Modal
          title={`Delete ${name} everywhere`}
          open={open}
          closable={{ disabled: isPending }}
          onCancel={() => {
            if (!isPending) setOpen(false);
          }}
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
                disabled={isPending || !use}
                onClick={() => mutate(name)}
              >
                Delete
              </Button>
            </>
          }
        >
          {use ? (
            <p className="break-words">{usedBy(use, huntName, enabled)}</p>
          ) : (
            checking && <p role="status">Checking which hunts use it.</p>
          )}
          <p>Its stored URL is deleted for good.</p>
          <ApiErrorNotification error={error ?? useError} />
        </Modal>
      </RbacProtected.Unrestricted>
    </RbacProtected>
  );
};
