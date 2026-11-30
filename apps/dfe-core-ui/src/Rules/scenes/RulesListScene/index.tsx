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
import { useSelectFirstItem } from '@/core/hooks/useSelectFirstItem';

const RulesListSceneBase = () => {
  const { setSelectedRuleName, data } = useListRulesContext();

  useSelectFirstItem({
    param: 'name',
    first: data.items[0]?.name,
    select: setSelectedRuleName,
  });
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
