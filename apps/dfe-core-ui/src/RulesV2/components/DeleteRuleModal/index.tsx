import { useDeleteRule } from '@/RulesV2/hooks/useDeleteRule';

import { awaitsReview } from '@/core/components/AwaitingReview';
import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Modal } from '@/core/components/Modal';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { announceRuleAwaitingReview } from '@/core/components/RuleReviewNotice';
import { IconExternalLink, IconTrash } from '@repo/dfe-icons';
import { App, Button, ButtonProps } from 'antd';
import { cloneElement, useState } from 'react';

interface DeleteRuleModalProps {
  rule: { name: string; display_name?: string | null };
  associatedHuntCount?: number;
  onSuccess?: () => void;
  trigger?: React.ReactElement<ButtonProps>;
}

export const DeleteRuleModal = ({
  rule,
  associatedHuntCount,
  onSuccess,
  trigger,
}: DeleteRuleModalProps) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const { mutate, isPending, error, reset } = useDeleteRule({
    onSuccess: (response) => {
      setOpen(false);
      // Main still carries the rule, so the caller has nothing to move off.
      if (response && awaitsReview(response)) {
        announceRuleAwaitingReview(notification, 'delete', {
          rule,
          review: response,
        });
        return;
      }
      onSuccess?.();
    },
  });
  const handleOpen = () => {
    reset();
    setOpen(true);
  };
  const handleDeleteRule = () => {
    mutate(rule.name);
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.rule_delete}>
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
              shape="circle"
              size="small"
              className="hover:border-error hover:text-error"
              aria-label={`Delete ${rule.display_name ?? rule.name}`}
              icon={<IconTrash />}
              onClick={handleOpen}
            />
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
            <span className="rounded-full bg-background dark:bg-dark-background">
              <Button
                type="default"
                shape="circle"
                size="small"
                disabled
                className="hover:border-error hover:text-error"
                aria-label={`Delete ${rule.display_name ?? rule.name}`}
                icon={<IconTrash />}
                onClick={handleOpen}
              />
            </span>
          )}
        </RbacProtected.Restricted>
      </RbacProtected>

      <Modal
        title={`Delete ${rule.display_name ?? rule.name}`}
        open={open}
        onCancel={() => setOpen(false)}
        closable={!isPending}
        mask={{ closable: !isPending }}
        keyboard={!isPending}
        footer={
          <>
            <Button
              loading={isPending}
              disabled={isPending}
              type="default"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              loading={isPending}
              disabled={isPending}
              type="primary"
              danger
              onClick={handleDeleteRule}
            >
              Delete
            </Button>
          </>
        }
      >
        {associatedHuntCount !== undefined && associatedHuntCount > 0 && (
          <NotificationCard
            title={`${associatedHuntCount} ${associatedHuntCount === 1 ? 'hunt is' : 'hunts are'} associated with this rule:`}
            description="You need to remove the rule from all hunts before deleting it."
            type="warning"
            action={
              <Button
                icon={<IconExternalLink />}
                type="default"
                target="_blank"
                rel="noopener noreferrer"
                href={`/hunts?rule=${encodeURIComponent(rule.name)}`}
              >
                View
              </Button>
            }
          />
        )}
        <p>Are you sure you want to delete this rule?</p>
        {error && <ApiErrorNotification error={error} />}
      </Modal>
    </>
  );
};
