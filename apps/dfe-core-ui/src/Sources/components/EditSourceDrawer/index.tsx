import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { UPDATE_SOURCE_MUTATION_KEY } from '@/Sources/hooks/useUpdateSource';
import { TSourceUpdateResponse } from '@/Sources/hooks/useUpdateSource/types';
import {
  announceAwaitingReview,
  awaitsReview,
} from '@/core/components/AwaitingReview';
import { announceNotApplied } from '@/Sources/utils/announceNotApplied';
import { IconEdit } from '@repo/dfe-icons';
import { useIsMutating } from '@tanstack/react-query';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useState } from 'react';
import { EditSourceForm } from './EditSourceForm';

interface EditSourceDrawerProps {
  open?: boolean;
  onClose?: () => void;
  trigger?: React.ReactElement<ButtonProps>;
  onSuccess?: (source: TSourceUpdateResponse) => void;
}

export const EditSourceDrawer = ({
  open,
  onClose,
  trigger,
  onSuccess,
}: EditSourceDrawerProps) => {
  const title = 'Edit Source';
  // The app's holder, so a notice outlives this drawer.
  const { notification: api } = App.useApp();
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);
  // The form owns the save, and the drawer stays open until it is answered.
  const isSaving =
    useIsMutating({ mutationKey: UPDATE_SOURCE_MUTATION_KEY }) > 0;

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const handleOnSuccess = (response: TSourceUpdateResponse) => {
    setIsDrawerVisible(false);
    onClose?.();
    if (awaitsReview(response)) {
      announceAwaitingReview(
        api,
        `${response.source} changes awaiting review`,
        {
          detail: `The changes to ${response.source} are saved on a review branch. They apply once the review is merged.`,
          review: response,
        },
      );
      return;
    }
    onSuccess?.(response);
    api.success({
      title: `${response.source} updated successfully`,
      placement: 'bottomLeft',
    });
    announceNotApplied(api, response);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.source_write}>
        <RbacProtected.Unrestricted>
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                setIsDrawerVisible(true);
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <Button
              type="default"
              className="border border-tertiary text-tertiary"
              icon={<IconEdit className="text-tertiary" />}
              onClick={() => setIsDrawerVisible(true)}
            >
              {title}
            </Button>
          )}
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          className="opacity-100 justify-start"
          tooltip={{ show: true, placement: 'left' }}
        >
          {trigger ? (
            cloneElement(trigger, {
              ...trigger.props,
              disabled: true,
              onClick: (event: React.MouseEvent<HTMLElement>) => {
                setIsDrawerVisible(true);
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <Button
              type="default"
              disabled
              className="border border-tertiary text-tertiary"
              icon={<IconEdit className="text-tertiary" />}
              onClick={() => setIsDrawerVisible(true)}
            >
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
        closable={!isSaving}
        classNames={{ body: 'pt-0' }}
      >
        <EditSourceForm onSuccess={handleOnSuccess} />
      </Drawer>
    </>
  );
};
