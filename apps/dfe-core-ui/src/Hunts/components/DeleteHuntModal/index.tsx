import { useDeleteHunt } from '@/Hunts/hooks/useDeleteHunt';

import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Tooltip } from '@/core/components/Tooltip';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useState } from 'react';

interface DeleteHuntModalProps {
  hunt: { name: string; display_name?: string | null };
  onSuccess?: () => void;
  trigger?: React.ReactElement<ButtonProps>;
}

export const DeleteHuntModal = ({
  hunt,
  onSuccess,
  trigger,
}: DeleteHuntModalProps) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const { mutate, isPending, error, reset } = useDeleteHunt({
    onSuccess: (response) => {
      setOpen(false);
      // Main still carries the hunt, so the caller has nothing to move off.
      if (response && awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(hunt.display_name || hunt.name),
          {
            detail: `${REVIEW_DETAIL.huntDelete} Its alert destinations stay, so delete any that no other hunt uses once the hunt is gone.`,
            review: response,
          },
        );
        return;
      }
      onSuccess?.();
    },
  });
  const handleDeleteHunt = () => {
    mutate(hunt.name);
  };

  const handleOpen = () => {
    reset();
    setOpen(true);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.hunt_delete}>
        <RbacProtected.Unrestricted>
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                handleOpen();
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <Tooltip
              destroyOnHidden
              title={`Delete ${hunt.display_name ?? hunt.name}`}
            >
              <Button
                type="default"
                shape="circle"
                size="small"
                className="hover:border-error hover:text-error"
                aria-label={`Delete ${hunt.display_name ?? hunt.name}`}
                icon={<IconTrash />}
                onClick={handleOpen}
              />
            </Tooltip>
          )}
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          className="justify-start opacity-100"
          tooltip={{ show: true, placement: 'left' }}
        >
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              disabled: true,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                handleOpen();
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <span className="rounded-full bg-background dark:bg-dark-background">
              <Button
                type="default"
                shape="circle"
                size="small"
                disabled
                className="hover:border-error hover:text-error"
                aria-label={`Delete ${hunt.display_name ?? hunt.name}`}
                icon={<IconTrash />}
                onClick={handleOpen}
              />
            </span>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title={`Delete ${hunt.display_name ?? hunt.name}`}
        open={open}
        onCancel={() => setOpen(false)}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={
          <>
            <Button
              loading={isPending}
              disabled={isPending}
              type="default"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              loading={isPending}
              disabled={isPending}
              type="primary"
              danger
              onClick={handleDeleteHunt}
            >
              Delete
            </Button>
          </>
        }
      >
        <p>Are you sure you want to delete this hunt?</p>
        <p>
          Alert destinations that no other hunt uses are deleted with it, and so
          are their stored URLs. A delete that waits for review leaves them in
          place.
        </p>

        {error && <FormNotification text={error.message} type="error" />}
      </Modal>
    </>
  );
};
