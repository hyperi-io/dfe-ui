import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useDeleteAlert } from '@/Hunts/hooks/useDeleteAlert';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

const usedBy = (hunts: string[]) => {
  if (hunts.length === 0) return 'No hunt uses it.';
  const count =
    hunts.length === 1 ? '1 hunt uses' : `${hunts.length} hunts use`;
  return `${count} it: ${hunts.join(', ')}. Notifications from ${
    hunts.length === 1 ? 'that hunt' : 'those hunts'
  } to it stop straight away.`;
};

export const DeleteAlertModal = ({
  name,
  hunts,
}: {
  name: string;
  /** The hunts that notify it. */
  hunts: string[];
}) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const { mutate, isPending, error } = useDeleteAlert({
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
          onClick={() => setOpen(true)}
        >
          Delete everywhere
        </Button>
        <Modal
          title={`Delete ${name} everywhere`}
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
          <p className="break-words">{usedBy(hunts)}</p>
          <ApiErrorNotification error={error} />
        </Modal>
      </RbacProtected.Unrestricted>
    </RbacProtected>
  );
};
