import { useDeleteSource } from '@/Sources/hooks/useDeleteSource';

import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Tooltip } from '@/core/components/Tooltip';
import {
  announceAwaitingReview,
  awaitsReview,
} from '@/core/components/AwaitingReview';
import { IconTrash } from '@repo/dfe-icons';
import { announceNotApplied } from '@/Sources/utils/announceNotApplied';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useState } from 'react';

interface DeleteSourceModalProps {
  source: string;
  onSuccess?: () => void;
  trigger?: React.ReactElement<ButtonProps>;
}

export const DeleteSourceModal = ({
  source,
  onSuccess,
  trigger,
}: DeleteSourceModalProps) => {
  const [open, setOpen] = useState(false);
  // The app's holder, so a notice outlives the deleted source's row.
  const { notification: api } = App.useApp();
  const { mutate, isPending, error } = useDeleteSource({
    onSuccess: (response) => {
      setOpen(false);
      // Main still carries the source, so the caller has nothing to move off.
      if (awaitsReview(response)) {
        announceAwaitingReview(api, `Delete of ${source} awaiting review`, {
          detail: `${source} stays in the list until the review is merged.`,
          review: response,
        });
        return;
      }
      // Any other message says what the delete left behind.
      if (response.message && response.message !== 'deleted') {
        api.warning({
          title: `${source} was deleted`,
          description: response.message,
          placement: 'bottomRight',
          duration: 0,
        });
      }
      announceNotApplied(api, response);
      onSuccess?.();
    },
  });
  const handleDeleteSource = () => {
    mutate(source);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.source_delete}>
        <RbacProtected.Unrestricted>
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                setOpen(true);
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <Tooltip destroyOnHidden title={`Delete ${source}`}>
              <Button
                type="default"
                shape="circle"
                size="small"
                className="hover:border-error hover:text-error"
                aria-label={`Delete ${source}`}
                icon={<IconTrash />}
                onClick={() => setOpen(true)}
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
                setOpen(true);
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <span className="bg-white rounded-full">
              <Button
                type="default"
                shape="circle"
                size="small"
                disabled
                className="hover:border-error hover:text-error"
                aria-label={`Delete ${source}`}
                icon={<IconTrash />}
                onClick={() => setOpen(true)}
              />
            </span>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title={`Delete ${source}`}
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
              onClick={handleDeleteSource}
            >
              Delete
            </Button>
          </>
        }
      >
        <p>Are you sure you want to delete this source?</p>
        <p className="mt-2">
          Any topics of its own go too, along with events on them not loaded
          yet, unless its definition no longer validates. The ClickHouse table
          and its rows stay. If the source had its own table, DFE Throughput
          stops counting them.
        </p>
        {error && <FormNotification text={error.message} type="error" />}
      </Modal>
    </>
  );
};
