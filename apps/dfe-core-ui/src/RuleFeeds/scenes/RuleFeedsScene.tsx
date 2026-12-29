'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Groups } from '@/RuleFeeds/components/Groups';
import { ItemDrawer } from '@/RuleFeeds/components/ItemDrawer';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { ToDecide } from '@/RuleFeeds/components/ToDecide';
import { useDecisions } from '@/RuleFeeds/hooks/decisions';
import { useRuleFeedsUrl } from '@/RuleFeeds/hooks/url';
import { count, TO_DECIDE } from '@/RuleFeeds/utils/words';
import { Spin, Tabs } from 'antd';
import { useState } from 'react';

const Base = () => {
  const { tab, setTab, open, closeItem } = useRuleFeedsUrl();
  const decisions = useDecisions();
  const waiting = (decisions.data ?? []).filter(({ state }) =>
    TO_DECIDE.includes(state),
  );
  // Picked once, so deciding the last rule doesn't move the person off the tab.
  const [landing, setLanding] = useState<string>();
  if (!landing && decisions.data) {
    setLanding(waiting.length ? 'decide' : 'groups');
  }

  const items = [
    {
      key: 'decide',
      label: decisions.data
        ? `To decide (${count(waiting.length)})`
        : 'To decide',
      children: decisions.error ? (
        <LoadError what="what waits on you" error={decisions.error} />
      ) : decisions.isLoading ? (
        <Spin />
      ) : (
        <ToDecide decisions={waiting} />
      ),
    },
    { key: 'groups', label: 'Groups', children: <Groups /> },
  ];
  return (
    <>
      <Tabs
        activeKey={tab ?? landing ?? 'decide'}
        onChange={setTab}
        items={items}
      />
      <ItemDrawer open={open} onClose={closeItem} />
    </>
  );
};

export const RuleFeedsScene = () => (
  <MainContentCard>
    <RbacProtected action={RbacProtected.rbacActions.rule_groups_read}>
      <RbacProtected.Unrestricted>
        <Base />
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted>
        <RbacProtected.RestrictedRoute />
      </RbacProtected.Restricted>
    </RbacProtected>
  </MainContentCard>
);
