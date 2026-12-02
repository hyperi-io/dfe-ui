import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useUpdateGroup } from '@/Settings/hooks/groups/useUpdateGroup';
import { IconEdit } from '@repo/dfe-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, notification } from 'antd';
import { useState } from 'react';
import { UpdateGroupForm, UpdateGroupFormData } from './UpdateGroupForm';

export const EditGroupDrawer = ({ group_name }: { group_name: string }) => {
  const [open, setOpen] = useState(false);
  const reauth = useReauthGrant(group_name, 'group');
  const [api, contextHolder] = notification.useNotification();

  const queryClient = useQueryClient();

  const {
    mutate: updateGroup,
    isPending,
    error,
    reset: resetUpdateGroup,
  } = useUpdateGroup({
    reauth: reauth.grant,
    group_name,
    onSuccess: () => {
      setOpen(false);
      reauth.drop();
      api.success({
        title: 'Group updated successfully',
        placement: 'bottomLeft',
      });

      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.groups.group({ name: group_name }),
      });
    },
  });

  const closeDrawer = () => {
    setOpen(false);
    reauth.drop();
    resetUpdateGroup();
  };

  const handleUpdateGroup = (values: UpdateGroupFormData) => {
    updateGroup(values, {
      onError: (refusal) => {
        if (reauth.askIfRequired(refusal, () => updateGroup(values))) {
          resetUpdateGroup();
        }
      },
    });
  };

  return (
    <>
      {contextHolder}
      <RbacProtected action={RbacProtected.rbacActions.group_write}>
        <RbacProtected.Unrestricted>
          <Button type="text" icon={<IconEdit />} onClick={() => setOpen(true)}>
            Edit Group
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          <Button
            disabled
            type="text"
            icon={<IconEdit />}
            onClick={() => setOpen(true)}
          >
            Edit Group
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      {reauth.modal}
      <Drawer
        title="Edit Group"
        open={open}
        onClose={closeDrawer}
        submitOnEnter
      >
        <UpdateGroupForm
          onFinish={handleUpdateGroup}
          group_name={group_name}
          error={error}
          isPending={isPending}
        />
      </Drawer>
    </>
  );
};
