import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { isUserAuthorized } from '@/core/components/RbacProtected/hooks/useRbac.helpers';
import { Tooltip } from '@/core/components/Tooltip';
import { useAuthMe } from '@/core/hooks/useAuthMe';
import { cn } from '@/core/utils/style';
import { useDeleteHelmFileVariable } from '@/Platform/hooks/helm/useDeleteHelmFileVariable';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';
import { DeleteVariableForm } from './DeleteVariableForm';

interface DeleteVariableModalProps {
  path: string;
  name: string;
  onSuccess?: () => void;
  disabled?: boolean;
  /** A governance policy locks the variable to holders of the override grant. */
  locked?: boolean;
  className?: string;
}

export const DeleteVariableModal = ({
  className,
  path,
  name,
  onSuccess,
  disabled,
  locked,
}: DeleteVariableModalProps) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();

  const {
    mutate: deleteVariable,
    isPending,
    error,
    reset,
  } = useDeleteHelmFileVariable({
    onSuccess: (response) => {
      setOpen(false);
      // The variable is still set, so the caller has nothing to drop.
      if (response && awaitsReview(response)) {
        announceAwaitingReview(notification, reviewTitle(`${name}/${path}`), {
          detail: REVIEW_DETAIL.helmVariableDelete,
          review: response,
        });
        return;
      }
      onSuccess?.();
      if (response?.changed === false) {
        notification.info({
          title: `No change: ${name}/${path} was not deleted`,
          placement: 'bottomLeft',
        });
        return;
      }
      notification.success({
        title: (
          <>
            <span className="font-semibold">{path}</span> deleted successfully
          </>
        ),
        placement: 'bottomLeft',
      });
    },
  });
  const { data: { permissions = [] } = {} } = useAuthMe();
  const refused =
    locked && !isUserAuthorized(new Set(permissions), 'helmvars:override');

  const close = () => {
    setOpen(false);
    reset();
  };

  return (
    <>
      <span className={cn('inline-flex', className)}>
        <RbacProtected action={RbacProtected.rbacActions.helmvars_write}>
          <RbacProtected.Unrestricted>
            <Tooltip
              destroyOnHidden
              title={
                refused
                  ? 'Locked by a governance policy'
                  : `Delete ${name}/${path} variable`
              }
            >
              <span className="inline-flex">
                <Button
                  type="text"
                  className="hover:text-error hover:bg-error/5"
                  aria-label={`Delete ${name}/${path}`}
                  icon={<IconTrash />}
                  onClick={() => setOpen(true)}
                  disabled={disabled || refused}
                  size="small"
                />
              </span>
            </Tooltip>
          </RbacProtected.Unrestricted>
          <RbacProtected.Restricted
            tooltip={{ show: true, placement: 'bottomRight', trigger: 'hover' }}
          >
            <Button
              type="text"
              className="hover:text-error hover:bg-error/5"
              aria-label={`Delete ${name}/${path}`}
              icon={<IconTrash />}
              disabled
              size="small"
            />
          </RbacProtected.Restricted>
        </RbacProtected>
      </span>

      <Modal
        title="Delete Variable"
        open={open}
        onCancel={close}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={null}
        destroyOnHidden
      >
        <DeleteVariableForm
          onFinish={() => deleteVariable({ name, path })}
          error={error}
          isPending={isPending}
          onCancel={close}
          path={path}
          name={name}
        />
      </Modal>
    </>
  );
};
