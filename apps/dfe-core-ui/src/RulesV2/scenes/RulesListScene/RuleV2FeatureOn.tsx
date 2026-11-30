import { ListRulesTree } from '@/RulesV2/components/ListRulesTree';
import { ViewRuleDetail } from '@/RulesV2/components/ViewRuleDetail';
import { Splitter } from '@/core/components/Splitter';
import {
  ListRulesProvider,
  useListRulesContext,
} from '@/core/contexts/ListRulesContextV2';
import { useEffect } from 'react';

export const RuleV2FeatureBase = () => {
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

export const RuleV2FeatureOn = () => {
  return (
    <ListRulesProvider>
      <RuleV2FeatureBase />
    </ListRulesProvider>
  );
};
