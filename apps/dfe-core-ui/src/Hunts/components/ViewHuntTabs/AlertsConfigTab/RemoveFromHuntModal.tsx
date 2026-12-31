import { awaitsReview } from '@/core/components/AwaitingReview';
import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useUnlinkDestination } from '@/Hunts/hooks/useUnlinkDestination';
import { IconLinkOff } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import type { ReviewFields } from '@/core/config/api/client.types';
import { useState } from 'react';

export const RemoveFromHuntModal = ({
  name,
  huntName,
  disabled,
  onHeld,
}: {
  name: string;
  huntName: string;
  disabled: boolean;
  /** The removal waits for review. */
  onHeld: (review: ReviewFields) => void;
}) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const { mutate, isPending, error, reset } = useUnlinkDestination({
    onSuccess: (data) => {
      setOpen(false);
      if (data && awaitsReview(data)) {
        onHeld(data);
        return;
      }
      notification.success({
        title: `Removed ${name} from this hunt`,
        placement: 'bottomLeft',
      });
    },
  });

  return (
    <RbacProtected action={RbacProtected.rbacActions.hunt_write}>
      <RbacProtected.Unrestricted>
        <Button
          size="small"
          aria-label={`Remove from this hunt: ${name}`}
          icon={<IconLinkOff />}
          disabled={disabled}
          onClick={() => {
            reset();
            setOpen(true);
          }}
        >
          Remove from this hunt
        </Button>
        <Modal
          title={`Remove ${name} from this hunt`}
          open={open}
          closable={{ disabled: isPending }}
          onCancel={() => {
            if (!isPending) setOpen(false);
          }}
          footer={
            <>
              <Button disabled={isPending} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="primary"
                loading={isPending}
                disabled={isPending}
                onClick={() => mutate({ hunt: huntName, destination: name })}
              >
                Remove
              </Button>
            </>
          }
        >
          <p>
            This hunt stops notifying it. The destination stays, and other hunts
            that use it are not changed.
          </p>
          <ApiErrorNotification error={error} />
        </Modal>
      </RbacProtected.Unrestricted>
    </RbacProtected>
  );
};
