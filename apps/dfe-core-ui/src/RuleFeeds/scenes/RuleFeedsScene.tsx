'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Feeds } from '@/RuleFeeds/components/Feeds';
import { Groups } from '@/RuleFeeds/components/Groups';
import { ItemDrawer } from '@/RuleFeeds/components/ItemDrawer';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { Reading } from '@/RuleFeeds/components/Reading';
import { ToDecide } from '@/RuleFeeds/components/ToDecide';
import { useDecisions } from '@/RuleFeeds/hooks/decisions';
import { useRuleFeedsUrl } from '@/RuleFeeds/hooks/url';
import { count, TO_DECIDE } from '@/RuleFeeds/utils/words';
import { Tabs } from 'antd';
import { useState } from 'react';

const { rule_groups_read, feeds_read } = RbacProtected.rbacActions;

const Base = () => {
  const { tab, setTab, open, closeItem } = useRuleFeedsUrl();
  const canGroups = RbacProtected.useRbac({
    action: rule_groups_read,
  }).isAuthorized;
  const canFeeds = RbacProtected.useRbac({ action: feeds_read }).isAuthorized;
  const decisions = useDecisions({ enabled: canGroups });
  const waiting = (decisions.data ?? []).filter(({ state }) =>
    TO_DECIDE.includes(state),
  );
  // Picked once, so deciding the last rule doesn't move the person off the tab.
  const [landing, setLanding] = useState<string>();
  if (!landing && decisions.data && decisions.isFetchedAfterMount) {
    setLanding(waiting.length ? 'decide' : 'groups');
  }

  const failed = decisions.error && (
    <LoadError
      what="what waits on you"
      error={decisions.error}
      onRetry={() => void decisions.refetch()}
    />
  );
  const groupTabs = [
    {
      key: 'decide',
      label: decisions.data
        ? `To decide (${count(waiting.length)})`
        : 'To decide',
      children: decisions.data ? (
        <div className="flex flex-col gap-2">
          {failed}
          <ToDecide decisions={waiting} read={decisions} />
        </div>
      ) : (
        failed || <Reading failure={decisions.failureReason} />
      ),
    },
    { key: 'groups', label: 'Groups', children: <Groups /> },
  ];
  const items = [
    ...(canGroups ? groupTabs : []),
    ...(canFeeds
      ? [{ key: 'feeds', label: 'Feeds', children: <Feeds /> }]
      : []),
  ];
  const usual = canGroups ? (landing ?? 'decide') : 'feeds';

  return (
    <>
      <p className="m-0">
        Feeds supply rules, and groups choose which of them run for which
        organisations. A rule that would match too much is held here until a
        person decides.
      </p>
      <Tabs
        activeKey={items.some(({ key }) => key === tab) && tab ? tab : usual}
        onChange={setTab}
        items={items}
      />
      <ItemDrawer open={open} onClose={closeItem} />
    </>
  );
};

export const RuleFeedsScene = () => (
  <MainContentCard>
    <RbacProtected action={[rule_groups_read, feeds_read]}>
      <RbacProtected.Unrestricted>
        <Base />
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted>
        <RbacProtected.RestrictedRoute />
      </RbacProtected.Restricted>
    </RbacProtected>
  </MainContentCard>
);
