import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useDestinationUse } from '@/Hunts/hooks/useAllDestinations';
import { useDeleteAlert } from '@/Hunts/hooks/useDeleteAlert';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import type { ReviewFields } from '@/core/config/api/client.types';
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
  disabled,
  onHeld,
}: {
  name: string;
  huntName: string;
  disabled: boolean;
  /** The delete waits for review. */
  onHeld: (review: ReviewFields) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [moved, setMoved] = useState(false);
  const {
    use,
    checking,
    error: useError,
    refetch,
  } = useDestinationUse({ name, huntName, since: openedAt, enabled: open });
  const { notification } = App.useApp();
  const { mutate, isPending, error, reset } = useDeleteAlert({
    onSuccess: (data) => {
      setOpen(false);
      if (data && awaitsReview(data)) {
        onHeld(data);
        return;
      }
      notification.success({
        title: `Destination ${name} deleted`,
        placement: 'bottomLeft',
      });
    },
    // The dialog shows the refusal itself.
    onError: () => undefined,
  });

  const busy = isPending || confirming;
  // Another person's link since the dialog opened is shown before anything goes.
  const confirm = async () => {
    setConfirming(true);
    const latest = await refetch();
    setConfirming(false);
    if (latest.error) return;
    const same =
      JSON.stringify(latest.data ?? undefined) === JSON.stringify(use);
    setMoved(!same);
    if (same) mutate(name);
  };

  return (
    <RbacProtected action={RbacProtected.rbacActions.alert_delete}>
      <RbacProtected.Unrestricted>
        <Button
          size="small"
          className="hover:border-error hover:text-error"
          aria-label={`Delete everywhere: ${name}`}
          icon={<IconTrash />}
          disabled={disabled}
          onClick={() => {
            reset();
            setMoved(false);
            setOpenedAt(Date.now());
            setOpen(true);
          }}
        >
          Delete everywhere
        </Button>
        <Modal
          title={`Delete ${name} everywhere`}
          open={open}
          closable={{ disabled: busy }}
          onCancel={() => {
            if (!busy) setOpen(false);
          }}
          footer={
            <>
              <Button
                type="default"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                danger
                loading={busy}
                disabled={busy || !use || Boolean(useError)}
                onClick={() => void confirm()}
              >
                Delete
              </Button>
            </>
          }
        >
          {use ? (
            <p className="break-words">{usedBy(use, huntName, use.enabled)}</p>
          ) : (
            checking && <p role="status">Checking which hunts use it.</p>
          )}
          {moved && (
            <p role="alert">
              This destination changed while the dialog was open. Check it
              before you delete.
            </p>
          )}
          <p>Its stored URL is deleted for good.</p>
          <ApiErrorNotification error={error ?? useError} />
          {useError && (
            <Button onClick={() => void refetch()}>Try again</Button>
          )}
        </Modal>
      </RbacProtected.Unrestricted>
    </RbacProtected>
  );
};
