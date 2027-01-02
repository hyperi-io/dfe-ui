import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import {
  RuleSaveSummary,
  ruleSaveNotice,
} from '@/RulesV2/components/RuleSaveNotice';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { announceRuleAwaitingReview } from '@/core/components/RuleReviewNotice';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { TRuleUpdateResponse } from '@/RulesV2/hooks/useUpdateRule/types';
import { IconEdit } from '@repo/dfe-icons';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useState } from 'react';
import { UpdateRuleForm } from './UpdateRuleForm';

interface UpdateRuleDrawerProps {
  rule: TRuleDetail;
  open?: boolean;
  onClose?: () => void;
  trigger?: React.ReactElement<ButtonProps>;
  onSuccess?: (rule: TRuleUpdateResponse) => void;
}

export const UpdateRuleDrawer = ({
  rule,
  open,
  onClose,
  trigger,
  onSuccess,
}: UpdateRuleDrawerProps) => {
  const title = 'Edit Rule';
  const { notification } = App.useApp();
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);
  const [isSaving, setIsSaving] = useState(false);

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const handleOnSuccess = (response: TRuleUpdateResponse) => {
    setIsDrawerVisible(false);
    onClose?.();
    if (awaitsReview(response)) {
      announceRuleAwaitingReview(notification, 'update', {
        rule: response.rule,
        review: response,
        children: <RuleSaveSummary response={response} />,
      });
      return;
    }
    onSuccess?.(response);
    notification.open(ruleSaveNotice(response, 'updated'));
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.rule_write}>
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
          className="justify-start opacity-100"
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
        size="80%"
        onClose={handleClose}
        closable={!isSaving}
      >
        <UpdateRuleForm
          key={rule.name}
          rule={rule}
          onSavingChange={setIsSaving}
          onSuccess={handleOnSuccess}
        />
      </Drawer>
    </>
  );
};
