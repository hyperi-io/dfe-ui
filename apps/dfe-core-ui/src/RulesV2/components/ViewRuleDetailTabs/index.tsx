import { EmptyDetail } from '@/core/components/EmptyDetail';
import { GenericErrorCard } from '@/core/components/GenericError';
import { useListRulesContext } from '@/core/contexts/ListRulesContextV2';
import { useFetchRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail';
import { Spin, Tabs } from 'antd';
import { ExecutionsTab } from './Executions';
import { RuleDetailActionMenu } from './RuleDetailActionMenu';
import { ViewRuleDetail } from './ViewRuleDetail';
import { HuntBanner } from './ViewRuleDetail/HuntBanner';

export const ViewRuleDetailTabs = () => {
  const { selectedRuleName } = useListRulesContext();
  const {
    data: ruleDetail,
    isLoading,
    error,
  } = useFetchRuleDetail({
    name: selectedRuleName,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spin />
      </div>
    );
  }

  if (error) {
    return (
      <GenericErrorCard
        title="Error fetching rule detail"
        description={error.message}
      />
    );
  }

  if (!ruleDetail) {
    return (
      <EmptyDetail
        title="No rule selected"
        description="Select a rule from the list to view its configuration."
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center w-full gap-2 text-lg font-medium">
          <span className="text-foreground/50 dark:text-dark-foreground/50">
            Rule Configuration:
          </span>{' '}
          {ruleDetail.display_name}
        </h4>
        <RuleDetailActionMenu rule={ruleDetail} />
      </div>
      <HuntBanner
        ruleName={selectedRuleName ?? ''}
        associatedHuntCount={ruleDetail.associated_hunt_count}
      />
      <Tabs
        className="-mt-3"
        items={[
          {
            key: 'configuration-details',
            label: 'Configuration Details',
            children: <ViewRuleDetail ruleDetail={ruleDetail} />,
          },
          {
            key: 'executions',
            label: 'Executions',
            children: selectedRuleName && (
              <ExecutionsTab name={selectedRuleName} />
            ),
          },
        ]}
      />
    </div>
  );
};
