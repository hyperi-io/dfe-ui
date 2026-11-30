'use client';

import { ListRulesTree } from '@/Rules/components/ListRulesTree';
import { ViewRuleDetail } from '@/Rules/components/ViewRuleDetail';
import { MainContentCard } from '@/core/components/ContentCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Splitter } from '@/core/components/Splitter';
import {
  ListRulesProvider,
  useListRulesContext,
} from '@/core/contexts/ListRulesContext';
import { useEffect } from 'react';

const RulesListSceneBase = () => {
  const { selectedRuleName, setSelectedRuleName, data } = useListRulesContext();

  useEffect(() => {
    if (!selectedRuleName && data && data.items.length > 0) {
      setSelectedRuleName(data.items[0].name);
    }
  }, [data, selectedRuleName, setSelectedRuleName]);
  return (
    <Splitter
      leftPanelContent={<ListRulesTree />}
      rightPanelContent={<ViewRuleDetail />}
    />
  );
};

export const RulesListScene = () => {
  return (
    <MainContentCard>
      <RbacProtected action={RbacProtected.rbacActions.rule_read}>
        <RbacProtected.Unrestricted>
          <ListRulesProvider>
            <RulesListSceneBase />
          </ListRulesProvider>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted>
          <RbacProtected.RestrictedRoute />
        </RbacProtected.Restricted>
      </RbacProtected>
    </MainContentCard>
  );
};
