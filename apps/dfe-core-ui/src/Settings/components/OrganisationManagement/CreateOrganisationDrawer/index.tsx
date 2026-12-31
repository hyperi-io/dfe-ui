import { awaitsReview } from '@/core/components/AwaitingReview';
import {
  CreateUpdateOrganisationForm,
  CreateUpdateOrganisationFormData,
} from '@/core/components/CreateUpdateOrganisationForm';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useCreateOrganisation } from '@/core/hooks/useCreateOrganisation';
import { IconPlus } from '@repo/dfe-icons';
import { Button, notification } from 'antd';
import { useState } from 'react';

export const CreateOrganisationDrawer = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [api, contextHolder] = notification.useNotification();

  const {
    mutate: createOrganisation,
    isPending,
    error,
    reset,
  } = useCreateOrganisation({
    onSuccess: (created) => {
      // The held notice says the organisation is created, and two would overlap.
      if (!awaitsReview(created)) {
        api.success({
          title: 'Organisation created successfully',
          placement: 'bottomLeft',
        });
      }
      close();
    },
  });

  // A refusal belongs to the attempt that drew it, not to the next opening.
  function close() {
    setIsOpen(false);
    reset();
  }

  const handleCreateOrganisation = (
    values: CreateUpdateOrganisationFormData,
  ) => {
    createOrganisation(values);
  };
  return (
    <>
      {contextHolder}
      <RbacProtected action={RbacProtected.rbacActions.org_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="primary"
            icon={<IconPlus />}
            onClick={() => setIsOpen(true)}
          >
            Configure New Organisation
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          tooltip={{ show: true, placement: 'bottomRight' }}
        >
          <Button disabled type="primary" icon={<IconPlus />}>
            Configure New Organisation
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title="Create Organisation"
        open={isOpen}
        onClose={close}
        closable={!isPending}
        submitOnEnter
      >
        <CreateUpdateOrganisationForm
          initialValues={{
            display_name: '',
            org_ids: [],
            name: '',
          }}
          onFinish={handleCreateOrganisation}
          error={error}
          isPending={isPending}
        />
      </Drawer>
    </>
  );
};
