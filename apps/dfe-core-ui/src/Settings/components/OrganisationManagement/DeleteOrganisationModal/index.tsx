import { awaitsReview } from '@/core/components/AwaitingReview';
import { ConfirmTarget } from '@/Settings/components/ConfirmTarget';
import { useDeleteOrganisation } from '@/Settings/hooks/organisations/useDeleteOrganisation';

import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { IconTrash } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useRef, useState } from 'react';
import { DeleteOrganisationForm } from './DeleteOrganisationForm';

interface DeleteOrganisationModalProps {
  org_name: string;
  display_name: string;
  disabled?: boolean;
  onSuccess?: () => void;
}

export const DeleteOrganisationModal = ({
  org_name,
  display_name,
  disabled,
  onSuccess,
}: DeleteOrganisationModalProps) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();

  // Deleting takes the org's accounts, keys and providers with it, so it asks for the password.
  const grant = useRef<string>(undefined);
  const { mutate, isPending, error, reset } = useDeleteOrganisation({
    reauth: () => grant.current,
    onSuccess: (response) => {
      grant.current = undefined;
      onSuccess?.();
      setOpen(false);
      // The held notice says the organisation is deleted, and two would overlap.
      if (response && awaitsReview(response)) return;
      notification.success({
        title: (
          <>
            <span className="font-semibold">{display_name}</span> deleted
            successfully
          </>
        ),
        placement: 'bottomLeft',
      });
    },
  });

  const close = () => {
    reset();
    setOpen(false);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.org_delete}>
        <RbacProtected.Unrestricted>
          <Button
            type="text"
            className="hover:text-error hover:bg-error/5"
            aria-label={`Delete ${display_name}`}
            icon={<IconTrash />}
            onClick={() => setOpen(true)}
            disabled={disabled}
          >
            Delete Organisation
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          <Button
            type="text"
            className="hover:text-error hover:bg-error/5"
            aria-label={`Delete ${display_name}`}
            icon={<IconTrash />}
            onClick={() => setOpen(true)}
            disabled
          >
            Delete Organisation
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title="Delete organisation?"
        open={open}
        destroyOnHidden
        onCancel={close}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={null}
      >
        <ConfirmTarget name={org_name} />
        <DeleteOrganisationForm
          onConfirm={(granted) => {
            grant.current = granted;
            mutate(org_name);
          }}
          error={error}
          isPending={isPending}
          onCancel={close}
          org_name={org_name}
        />
      </Modal>
    </>
  );
};
