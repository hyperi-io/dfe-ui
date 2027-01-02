import { awaitsReview } from '@/core/components/AwaitingReview';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  CreateUpdateOrganisationForm,
  CreateUpdateOrganisationFormData,
} from '@/core/components/CreateUpdateOrganisationForm';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { TOrganisationListSummary } from '@/core/hooks/useFetchInfiniteFilteredOrganisations/types';
import { useUpdateOrganisation } from '@/Settings/hooks/organisations/useUpdateOrganisation';
import { IconEdit } from '@repo/dfe-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, ButtonProps, notification } from 'antd';
import { useState } from 'react';
import { isNotApplied } from '@/Settings/components/OrganisationManagement/NotApplied';

export const EditOrganisationDrawer = ({
  organisation,
  buttonType = 'text',
}: {
  organisation: TOrganisationListSummary;
  buttonType?: ButtonProps['type'];
}) => {
  const [open, setOpen] = useState(false);
  // The values the form opened with, which a list read behind it must not move.
  const [opened, setOpened] = useState<CreateUpdateOrganisationFormData>();
  // Fields a failed save sent, which the engine may hold though the form went back.
  const [unsettled, setUnsettled] = useState<string[]>([]);
  const [api, contextHolder] = notification.useNotification();

  const queryClient = useQueryClient();

  const reauth = useReauthGrant(organisation.name, 'org');
  const {
    mutate: updateOrganisation,
    isPending,
    error,
    reset,
  } = useUpdateOrganisation({
    org_name: organisation.name,
    reauth: reauth.grant,
    onSuccess: (updated) => {
      reauth.drop();
      // The held and not-applied notices say it is saved, and two would overlap.
      if (!awaitsReview(updated) && !isNotApplied(updated)) {
        api.success({
          title: 'Organisation updated successfully',
          placement: 'bottomLeft',
        });
      }
      close();
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.orgs.org({ name: organisation.name }),
      });
    },
  });

  // A refusal belongs to the attempt that drew it, not to the next opening.
  function close() {
    setOpen(false);
    reset();
  }

  /** The engine stamps an org with no IDs with its name, so show that. */
  function storedIds() {
    const { name, org_ids } = organisation;
    return org_ids?.length ? org_ids : [name];
  }

  function show() {
    const { name, display_name } = organisation;
    setOpened({ name, display_name, org_ids: storedIds() });
    setUnsettled([]);
    setOpen(true);
  }

  const handleUpdateOrganisation = (
    values: CreateUpdateOrganisationFormData,
  ) => {
    // A field left as it was keeps what is stored, which another writer may have changed.
    const renamed =
      values.display_name !== opened?.display_name ||
      unsettled.includes('display_name');
    const moved =
      JSON.stringify(values.org_ids) !== JSON.stringify(opened?.org_ids) ||
      unsettled.includes('org_ids');
    const body = {
      ...(renamed && { display_name: values.display_name }),
      ...(moved && { org_ids: values.org_ids }),
      // A save of nothing sends the stored IDs, so the engine tries the apps again.
      ...(!renamed && !moved && { org_ids: storedIds() }),
    };
    const unsettle = () =>
      setUnsettled((held) => [...held, ...Object.keys(body)]);
    // The engine refuses a clashing ID before it asks for the password, so the password is asked for only when the engine says the change needs it.
    updateOrganisation(body, {
      onError: (refusal) => {
        const retry = () => updateOrganisation(body, { onError: unsettle });
        if (reauth.askIfRequired(refusal, retry)) {
          reset();
          return;
        }
        unsettle();
      },
    });
  };

  return (
    <>
      {contextHolder}
      {reauth.modal}
      <RbacProtected action={RbacProtected.rbacActions.org_write}>
        <RbacProtected.Unrestricted>
          <Button
            type={buttonType}
            aria-label={`Edit ${organisation.display_name}`}
            icon={<IconEdit />}
            onClick={show}
          >
            Edit Organisation
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          <Button
            type={buttonType}
            htmlType="button"
            icon={<IconEdit />}
            disabled
            aria-label={`Edit ${organisation.display_name}`}
          >
            Edit Organisation
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title="Edit Organisation"
        open={open}
        onClose={close}
        closable={!isPending}
        submitOnEnter
      >
        <CreateUpdateOrganisationForm
          initialValues={opened}
          onFinish={handleUpdateOrganisation}
          error={error}
          isPending={isPending}
          disabledFields={{
            name: true,
          }}
        />
      </Drawer>
    </>
  );
};
