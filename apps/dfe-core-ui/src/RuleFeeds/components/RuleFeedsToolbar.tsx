'use client';

import { RbacProtected } from '@/core/components/RbacProtected';
import { Toolbar } from '@/core/components/Toolbar';
import { GroupDrawer } from '@/RuleFeeds/components/GroupDrawer';
import { useCanWriteGroups } from '@/RuleFeeds/hooks/groups';
import { IconPlus } from '@repo/dfe-icons';
import { Button } from 'antd';
import { useState } from 'react';

export const RuleFeedsToolbar = () => {
  const [creating, setCreating] = useState(false);
  const canRead = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.rule_groups_read,
  }).isAuthorized;
  const canWrite = useCanWriteGroups();

  return (
    <Toolbar>
      <span className="grow font-semibold text-tertiary">Rule feeds</span>
      {canRead && (
        <Button
          type="primary"
          icon={<IconPlus />}
          disabled={!canWrite}
          onClick={() => setCreating(true)}
        >
          New group
        </Button>
      )}
      <GroupDrawer
        target={creating ? '' : null}
        onClose={() => setCreating(false)}
      />
    </Toolbar>
  );
};
