import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Tooltip } from '@/core/components/Tooltip';
import { useListSourcesContext } from '@/Sources/contexts/ListSourcesContext';
import { useCreateSource } from '@/Sources/hooks/useCreateSource';
import { announceNotApplied } from '@/Sources/utils/announceNotApplied';
import { keepStoredFields } from '@/Sources/utils/transformSourceData/keepStoredFields';
import { transformSourceFormDataToRequestBody } from '@/Sources/utils/transformSourceData/transformSourceFormDataToRequestBody';
import {
  announceAwaitingReview,
  awaitsReview,
} from '@/core/components/AwaitingReview';
import { IconCopy } from '@repo/dfe-icons';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useState } from 'react';
import { CloneSourceContent } from './CloneSourceContent';

export const CloneSourceDrawer = ({
  open,
  onClose,
  sourceName,
  sourceVersion,
  trigger,
}: {
  open?: boolean;
  onClose?: () => void;
  sourceName: string;
  sourceVersion: string;
  trigger?: React.ReactElement<ButtonProps>;
}) => {
  const title = 'Clone Source';
  // The app's holder, so a notice outlives this drawer and the view around it.
  const { notification: api } = App.useApp();
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const { setSelectedSource } = useListSourcesContext();
  const {
    mutate: createSourceMutation,
    isPending,
    error,
    reset: resetCreateSource,
  } = useCreateSource({
    onSuccess: (response) => {
      setIsDrawerVisible(false);
      if (awaitsReview(response)) {
        announceAwaitingReview(api, `${response.source} awaiting review`, {
          detail: `The clone ${response.source} is saved on a review branch. It is added once the review is merged.`,
          review: response,
        });
        return;
      }
      setSelectedSource({
        source_name: response.source,
        source_version: response.current,
      });
      api.success({
        title: 'Source cloned successfully',
        placement: 'bottomLeft',
      });
      announceNotApplied(api, response);
    },
  });

  const handleOpen = () => {
    resetCreateSource();
    setIsDrawerVisible(true);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.source_write}>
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
            <Tooltip destroyOnHidden title={`Clone ${sourceName}`}>
              <Button
                type="default"
                shape="circle"
                size="small"
                aria-label={`Clone ${sourceName}`}
                icon={<IconCopy />}
                onClick={handleOpen}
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
                handleOpen();
                trigger.props.onClick?.(event);
              },
            })
          ) : (
            <span className="bg-white rounded-full">
              <Button
                type="default"
                shape="circle"
                disabled
                size="small"
                aria-label={`Clone ${sourceName}`}
                icon={<IconCopy />}
                onClick={handleOpen}
              />
            </span>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title={title}
        open={isDrawerVisible}
        size="60%"
        onClose={handleClose}
        closable={!isPending}
        classNames={{ body: 'pt-0' }}
      >
        <CloneSourceContent
          sourceName={sourceName}
          sourceVersion={sourceVersion}
          onFinish={(values, original) =>
            createSourceMutation(
              keepStoredFields(
                transformSourceFormDataToRequestBody(values),
                original,
              ),
            )
          }
          onValuesChange={resetCreateSource}
          isPending={isPending}
          error={error}
        />
      </Drawer>
    </>
  );
};
