import { ListRulesTree } from '@/RulesV2/components/ListRulesTree';
import { ViewRuleDetailTabs } from '@/RulesV2/components/ViewRuleDetailTabs';
import { Splitter } from '@/core/components/Splitter';
import {
  ListRulesProvider,
  useListRulesContext,
} from '@/RulesV2/contexts/ListRulesContextV2';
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
      rightPanelContent={<ViewRuleDetailTabs />}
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
