import { AceEditor } from '@/core/components/AceEditor';
import { Drawer } from '@/core/components/Drawer';
import { NotificationCard } from '@/core/components/NotificationCard';
import { isUserAuthorized } from '@/core/components/RbacProtected/hooks/useRbac.helpers';
import { Tooltip } from '@/core/components/Tooltip';
import { useAuthMe } from '@/core/hooks/useAuthMe';
import { useFetchGovernanceActionDetail } from '@/Platform/hooks/governance/useFetchGovernanceActionDetail';
import { useInvokeGovernanceAction } from '@/Platform/hooks/governance/useInvokeGovernanceAction';

import { IconArrowUpRight } from '@repo/dfe-icons';
import { Button } from 'antd';
import { useState } from 'react';

const dataListTermStyle = 'text-foreground/50 dark:text-foreground/50';
const EmptyText = () => (
  <span className="text-foreground/50 dark:text-foreground/50">None</span>
);

export const InvokeActionDrawer = ({ name }: { name: string }) => {
  const [isOpen, setIsOpen] = useState(false);

  const {
    data,
    mutate: invokeGovernanceAction,
    isPending,
    error,
  } = useInvokeGovernanceAction();

  // The engine gates an invocation on the permission the action itself names.
  const { data: action, error: unread } = useFetchGovernanceActionDetail({
    name,
  });
  const { data: { permissions = [] } = {} } = useAuthMe();
  const allowed =
    !!action && isUserAuthorized(new Set(permissions), action.required_action);

  const handleInvokeGovernanceAction = () => {
    invokeGovernanceAction({ name });
    setIsOpen(true);
  };

  return (
    <>
      <Tooltip
        title={
          action && !allowed
            ? `Needs ${action.required_action}`
            : !action && unread?.message
        }
      >
        <span className="flex w-full">
          <Button
            type="text"
            disabled={!allowed || isPending}
            loading={isPending}
            onClick={handleInvokeGovernanceAction}
            icon={<IconArrowUpRight />}
          >
            Invoke Action
          </Button>
        </span>
      </Tooltip>

      <Drawer
        title="Invoke Action"
        open={isOpen}
        closable={!isPending}
        onClose={() => setIsOpen(false)}
      >
        {isPending && <p role="status">Waiting for the engine.</p>}
        {error && (
          <NotificationCard
            title="Error"
            description={error.message}
            type="error"
          />
        )}
        {data && (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
              <dt className={dataListTermStyle}>Auto Merged</dt>
              <dd>{data.auto_merged ? 'Yes' : 'No'}</dd>
              <dt className={dataListTermStyle}>Dry Run</dt>
              <dd>{data.dry_run ? 'Yes' : 'No'}</dd>
              <dt className={dataListTermStyle}>Changed</dt>
              <dd>{data.changed ? 'Yes' : 'No'}</dd>
              <dt className={dataListTermStyle}>Commit SHA</dt>
              <dd>{data.commit_sha || <EmptyText />}</dd>
              <dt className={dataListTermStyle}>Review Required</dt>
              <dd>{data.review_required ? 'Yes' : 'No'}</dd>
              <dt className={dataListTermStyle}>PR URL</dt>
              <dd>{data.pr_url || <EmptyText />}</dd>
            </dl>

            {data.not_shown.length > 0 && (
              <NotificationCard
                type="warning"
                title="The diff is not the whole change"
                description={`You may not read: ${data.not_shown.join(', ')}`}
              />
            )}

            {data.diff && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Diff</p>
                <AceEditor
                  value={JSON.stringify(data.diff, null, 2)}
                  name="diff"
                  mode="json"
                  readOnly
                />
              </div>
            )}
          </div>
        )}
      </Drawer>
    </>
  );
};
