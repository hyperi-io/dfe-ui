import { awaitsReview } from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { cn } from '@/core/utils/style';
import { DeployedSourceDetails } from '@/Sources/components/DeployedSourceDetails';
import { useDeploySource } from '@/Sources/hooks/useDeploySource';
import { usePlanSource } from '@/Sources/hooks/usePlanSource';
import { announceNotApplied } from '@/Sources/utils/announceNotApplied';
import { IconRocket } from '@repo/dfe-icons';
import { App, Button } from 'antd';
import { useState } from 'react';
import { PlanSourceDetails } from './PlanSourceDetails';

export const DeploySourceDrawer = ({
  open,
  onClose,
  source_name,
  version,
  disabled = false,
  classNames,
  onSuccess,
}: {
  open?: boolean;
  onClose?: () => void;
  source_name: string;
  version: string;
  disabled?: boolean;
  classNames?: {
    button?: string;
  };
  onSuccess?: {
    onDeploySuccess?: () => void;
  };
}) => {
  const title = 'Deploy Source';
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);
  const { notification } = App.useApp();

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const { mutate: planSourceMutation, ...planSourceData } = usePlanSource();

  const handleTriggerPlan = () => {
    setIsDrawerVisible(true);
    deploySourceData.reset();
    planSourceMutation({ name: source_name, version });
  };

  const { mutate: deployMutation, ...deploySourceData } = useDeploySource({
    onSuccess: (response) => {
      // A run that applied nothing stays open on its errors.
      if (!response.applied && !awaitsReview(response)) return;
      handleClose();
      // A held deploy applied nothing, and the tab's card says it is waiting.
      if (awaitsReview(response)) return;
      announceNotApplied(notification, response);
      onSuccess?.onDeploySuccess?.();
    },
  });

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.source_deploy}>
        <RbacProtected.Unrestricted>
          <Button
            className={cn('flex items-center gap-2', classNames?.button)}
            type="primary"
            loading={planSourceData.isPending}
            disabled={disabled}
            onClick={() => handleTriggerPlan()}
          >
            Deploy <IconRocket />
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          tooltip={{
            show: true,
            placement: 'bottom',
          }}
        >
          <Button
            className={cn('flex items-center gap-2', classNames?.button)}
            type="primary"
            disabled
          >
            Deploy <IconRocket />
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title={title}
        open={isDrawerVisible}
        size="60%"
        onClose={handleClose}
        // A running deploy keeps its drawer, so it cannot be started a second time.
        closable={!deploySourceData.isPending}
      >
        <div className="flex flex-col gap-4">
          {(deploySourceData.data || deploySourceData.error) && (
            <DeployedSourceDetails {...deploySourceData} />
          )}
          {!deploySourceData.data &&
            (planSourceData.data || planSourceData.error) && (
              <PlanSourceDetails
                {...planSourceData}
                source_name={source_name}
                version={version}
                onDeploy={deployMutation}
                isPending={deploySourceData.isPending}
              />
            )}
        </div>
      </Drawer>
    </>
  );
};
