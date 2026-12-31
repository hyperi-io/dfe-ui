import { ButtonLinkSavedSearch } from '@/core/components/ButtonLinkSavedSearch';
import {
  CreateUpdateRuleForm,
  CreateUpdateRuleFormData,
  DEFAULT_ESTIMATE_COST,
} from '@/core/components/CreateUpdateRuleForm';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import {
  RuleSaveSummary,
  ruleSaveNotice,
} from '@/core/components/RuleSaveNotice';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { announceRuleAwaitingReview } from '@/core/components/RuleReviewNotice';
import { useListRulesContext } from '@/core/contexts/ListRulesContext';
import { useCreateRule } from '@/core/hooks/useCreateRule';
import { TRuleCreateResponse } from '@/core/hooks/useCreateRule/types';

import { App, Button, ButtonProps } from 'antd';
import { useState } from 'react';

export const CreateCustomRuleDrawer = ({
  open,
  onClose,
  onSuccess,
  redirectOnCreate = true,
  classNames,
  button = {
    type: 'text',
  },
  showCreateFromSearch = false,
}: {
  open?: boolean;
  onClose?: () => void;
  onSuccess?: (response: TRuleCreateResponse) => void;
  redirectOnCreate?: boolean;
  classNames?: {
    button?: ButtonProps['classNames'];
  };
  button?: {
    type: 'text' | 'default';
    className?: string;
    icon?: React.ReactNode;
  };
  showCreateFromSearch?: boolean;
}) => {
  const title = 'Add Custom Rule';
  const { notification } = App.useApp();
  const { isAuthorized, isLoading: isCheckingRole } = useRbac({
    action: RbacProtected.rbacActions.rule_write,
  });
  const [isDrawerVisible, setIsDrawerVisible] = useState(open);

  const handleClose = () => {
    setIsDrawerVisible(false);
    onClose?.();
  };

  const { setSelectedRuleName } = useListRulesContext();
  const {
    mutate: createRuleMutation,
    isPending,
    error,
    reset: resetCreateRule,
  } = useCreateRule({
    onSuccess: (response) => {
      // A held rule is not on main, so nothing may select or use it yet.
      if (awaitsReview(response)) {
        setIsDrawerVisible(false);
        announceRuleAwaitingReview(notification, 'create', {
          rule: response.rule,
          review: response,
          children: <RuleSaveSummary response={response} />,
        });
        return;
      }
      if (redirectOnCreate) {
        setSelectedRuleName(response.rule.name);
      }
      setIsDrawerVisible(false);
      notification.open(ruleSaveNotice(response, 'created'));
      onSuccess?.(response);
    },
  });
  const handleCreateRule = (values: CreateUpdateRuleFormData) => {
    createRuleMutation({
      ...values,
      source_type: 'raw',
      estimate_cost: values.estimate_cost ?? DEFAULT_ESTIMATE_COST,
      cost_window_minutes: values.cost_window_minutes
        ? Number(values.cost_window_minutes)
        : 0,
    });
  };
  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.rule_write}>
        <RbacProtected.Unrestricted>
          <Button
            type={button.type}
            className={button.className}
            classNames={classNames?.button}
            icon={button.icon}
            onClick={() => setIsDrawerVisible(true)}
          >
            {title}
          </Button>
          {showCreateFromSearch && <ButtonLinkSavedSearch target="_blank" />}
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          visibleTo={RbacProtected.rbacActions.rule_read}
          tooltip={{
            show: true,
            placement: 'bottom',
          }}
        >
          <Button
            type={button.type}
            disabled
            className={button.className}
            classNames={classNames?.button}
            icon={button.icon}
            onClick={() => setIsDrawerVisible(true)}
          >
            {title}
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title={title}
        open={isDrawerVisible}
        size="80%"
        onClose={handleClose}
        closable={!isPending}
      >
        <CreateUpdateRuleForm
          onFinish={handleCreateRule}
          onValuesChange={resetCreateRule}
          isPending={isPending}
          error={error}
          blockedReason={
            isAuthorized || isCheckingRole
              ? undefined
              : 'You no longer have permission to add rules.'
          }
          buttonLabel={title}
          initialValues={{
            name: '',
            user_sql: '',
            severity: 'medium',
            source_type: 'raw',
            cel_filter: '',
            hunt_name: '',
          }}
        />
      </Drawer>
    </>
  );
};
