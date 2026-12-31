import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  sentForReviewTitle,
} from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import {
  CreateUpdateHuntForm,
  CreateUpdateHuntFormData,
} from '@/Hunts/components/CreateUpdateHuntForm';
import { useListHuntsContext } from '@/Hunts/contexts/ListHuntsContext';
import { useCreateHunt } from '@/Hunts/hooks/useCreateHunt';
import { transformHuntFormDataToCreateRequest } from '@/Hunts/utils/transformHuntData/transformHuntDetailToFormData';

import { IconPlus } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';

export const CreateHuntDrawer = ({
  open,
  onClose,
}: {
  open?: boolean;
  onClose?: () => void;
}) => {
  const title = 'Add Hunt';
  const { notification } = App.useApp();
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const { setSelectedHuntName } = useListHuntsContext();
  const {
    mutate: createHuntMutation,
    isPending,
    error,
    reset,
  } = useCreateHunt({
    onSuccess: (response) => {
      setIsDrawerVisible(false);
      // A held hunt is not on main, so nothing may select it yet.
      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          sentForReviewTitle(response.display_name || response.name),
          { detail: REVIEW_DETAIL.huntCreate, review: response },
        );
        return;
      }
      setSelectedHuntName(response.name);
      notification.success({
        title: 'Hunt created successfully',
        placement: 'bottomLeft',
      });
    },
  });
  const handleCreateHunt = (values: CreateUpdateHuntFormData) => {
    createHuntMutation(transformHuntFormDataToCreateRequest(values));
  };
  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.hunt_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="default"
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
            onClick={() => {
              reset();
              setIsDrawerVisible(true);
            }}
          >
            {title}
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          visibleTo={RbacProtected.rbacActions.hunt_read}
          tooltip={{
            show: true,
            placement: 'bottom',
          }}
        >
          <Button
            type="default"
            disabled
            className="border border-tertiary text-tertiary"
            icon={<IconPlus className="text-tertiary" />}
            onClick={() => setIsDrawerVisible(true)}
          >
            {title}
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title={title}
        open={isDrawerVisible}
        size="60%"
        onClose={handleClose}
        closable={!isPending}
      >
        <CreateUpdateHuntForm
          onFinish={handleCreateHunt}
          isPending={isPending}
          error={error}
          buttonLabel={title}
          initialValues={{
            name: '',
            customers: [],
            rules: [],
            cron: ['*/15 * * * *'],
            log_buffer: 60,
            display_name: '',
            global_target_table_name: '',
            global_source_table_name: '',
            enabled: true,
          }}
        />
      </Drawer>
    </>
  );
};
