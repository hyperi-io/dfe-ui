import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useDeleteGovernancePolicy } from '@/Platform/hooks/governance/useDeleteGovernancePolicy';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

interface DeletePolicyModalProps {
  policy_name: string;
  onSuccess?: () => void;
  disabled?: boolean;
}

export const DeletePolicyModal = ({
  policy_name,
  onSuccess,
  disabled,
}: DeletePolicyModalProps) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();

  const { mutate, isPending, error, reset } = useDeleteGovernancePolicy({
    onSuccess: (response) => {
      setOpen(false);
      // Main still carries it, so the caller has nothing to move off.
      if (response && awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(`Policy ${policy_name}`),
          {
            detail: REVIEW_DETAIL.governanceDelete,
            review: response,
          },
        );
        return;
      }
      onSuccess?.();
      notification.success({
        title: (
          <>
            <span className="font-semibold">{policy_name}</span> deleted
            successfully
          </>
        ),
        placement: 'bottomLeft',
      });
    },
  });
  const handleDeletePolicy = () => {
    mutate({ name: policy_name });
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.governance_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="text"
            className="hover:text-error hover:bg-error/5"
            aria-label={`Delete ${policy_name}`}
            icon={<IconTrash />}
            onClick={() => {
              reset();
              setOpen(true);
            }}
            disabled={disabled}
          >
            Delete Policy
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          <Button
            type="text"
            htmlType="button"
            className="hover:text-error hover:bg-error/5"
            aria-label={`Delete ${policy_name}`}
            icon={<IconTrash />}
            disabled
          >
            Delete Policy
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title="Delete Policy"
        open={open}
        onCancel={() => setOpen(false)}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={null}
      >
        <p>
          Are you sure you want to delete{' '}
          <span className="font-semibold">{policy_name}</span>?
        </p>

        {error && <FormNotification text={error?.message} type="error" />}

        <div className="flex w-full justify-end gap-x-2">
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
            onClick={handleDeletePolicy}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </>
  );
};
