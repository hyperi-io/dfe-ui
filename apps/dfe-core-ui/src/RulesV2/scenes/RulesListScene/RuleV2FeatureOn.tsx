import { ListRulesTree } from '@/RulesV2/components/ListRulesTree';
import { ViewRuleDetail } from '@/RulesV2/components/ViewRuleDetail';
import { Splitter } from '@/core/components/Splitter';
import {
  ListRulesProvider,
  useListRulesContext,
} from '@/core/contexts/ListRulesContextV2';
import { useSelectFirstItem } from '@/core/hooks/useSelectFirstItem';

export const RuleV2FeatureBase = () => {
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

export const RuleV2FeatureOn = () => {
  return (
    <ListRulesProvider>
      <RuleV2FeatureBase />
    </ListRulesProvider>
  );
};
