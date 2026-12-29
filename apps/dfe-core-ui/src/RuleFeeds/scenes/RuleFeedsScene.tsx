'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ToDecide } from '@/RuleFeeds/components/ToDecide';
import { useDecisions } from '@/RuleFeeds/hooks/decisions';
import { useRuleFeedsUrl } from '@/RuleFeeds/hooks/url';
import { count, TO_DECIDE } from '@/RuleFeeds/utils/words';
import { Spin, Tabs } from 'antd';

const Base = () => {
  const { tab, setTab } = useRuleFeedsUrl();
  const decisions = useDecisions();
  const waiting = (decisions.data ?? []).filter(({ state }) =>
    TO_DECIDE.includes(state),
  );

  const items = [
    {
      key: 'decide',
      label: decisions.data
        ? `To decide (${count(waiting.length)})`
        : 'To decide',
      children: decisions.error ? (
        <NotificationCard
          type="error"
          title="Could not read what waits on you"
          description={decisions.error.message}
        />
      ) : decisions.isLoading ? (
        <Spin />
      ) : (
        <ToDecide decisions={waiting} />
      ),
    },
  ];
  return <Tabs activeKey={tab ?? 'decide'} onChange={setTab} items={items} />;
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
