import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import {
  CreateUpdateHuntForm,
  CreateUpdateHuntFormData,
} from '@/Hunts/components/CreateUpdateHuntForm';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { useUpdateHunt } from '@/Hunts/hooks/useUpdateHunt';
import { THuntUpdateResponse } from '@/Hunts/hooks/useUpdateHunt/types';
import {
  transformHuntDetailToFormData,
  transformHuntFormDataToUpdateRequest,
} from '@/Hunts/utils/transformHuntData/transformHuntDetailToFormData';
import { isFeedHunt } from '@/Hunts/utils/feedHunt';
import { ruleTitle } from '@/Hunts/utils/ruleTitle';
import { IconEdit } from '@repo/dfe-icons';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useMemo, useState } from 'react';

interface UpdateHuntDrawerProps {
  hunt: THuntDetailResponse;
  open?: boolean;
  onClose?: () => void;
  trigger?: React.ReactElement<ButtonProps>;
  onSuccess?: (hunt: THuntUpdateResponse) => void;
}

export const UpdateHuntDrawer = ({
  hunt,
  open,
  onClose,
  trigger,
  onSuccess,
}: UpdateHuntDrawerProps) => {
  const title = 'Edit Hunt';
  const { notification } = App.useApp();
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);

  // The form, the request and the changed check all stand on the hunt as opened.
  const [opened, setOpened] = useState(hunt);
  const initialValues = useMemo(
    () => transformHuntDetailToFormData(opened),
    [opened],
  );

  const ruleTitles = Object.fromEntries(
    (opened.rules ?? []).map((rule) => [rule.rule_name, ruleTitle(rule)]),
  );

  const autoDisabled =
    opened.auto_disabled_at == null
      ? null
      : {
          at: opened.auto_disabled_at,
          reason: opened.auto_disabled_reason ?? '',
        };

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const {
    mutate: updateHuntMutation,
    isPending,
    error,
    reset,
  } = useUpdateHunt({
    name: opened.name,
    openedOn: opened,
    onSuccess: (response) => {
      setIsDrawerVisible(false);
      onClose?.();
      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(response.display_name || response.name),
          { detail: REVIEW_DETAIL.huntUpdate, review: response },
        );
        return;
      }
      onSuccess?.(response);
      notification.success({
        title: `Hunt ${response.display_name || response.name} updated successfully`,
        placement: 'bottomLeft',
      });
    },
  });

  const handleUpdateHunt = (values: CreateUpdateHuntFormData) => {
    updateHuntMutation(transformHuntFormDataToUpdateRequest(values, opened));
  };

  const handleOpen = () => {
    setOpened(hunt);
    reset();
    setIsDrawerVisible(true);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.hunt_write}>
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
            <Button
              type="default"
              className="border border-tertiary text-tertiary"
              icon={<IconEdit className="text-tertiary" />}
              onClick={handleOpen}
            >
              {title}
            </Button>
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
            })
          ) : (
            <Button type="default" disabled icon={<IconEdit />}>
              {title}
            </Button>
          )}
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
          key={opened.name}
          onFinish={handleUpdateHunt}
          isPending={isPending}
          error={error}
          initialValues={initialValues}
          autoDisabled={autoDisabled}
          generated={isFeedHunt(opened.name)}
          ruleTitles={ruleTitles}
          disabledFields={{
            name: true,
          }}
        />
      </Drawer>
    </>
  );
};
