'use client';

import { EmptyDetail } from '@/core/components/EmptyDetail';
import { GenericErrorCard } from '@/core/components/GenericError';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { useListRulesContext } from '@/RulesV2/contexts/ListRulesContextV2';
import { useFetchRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail';
import { Spin, Tabs } from 'antd';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { ExecutionsTab } from './Executions';
import { RuleDetailActionMenu } from './RuleDetailActionMenu';
import { ViewRuleDetail } from './ViewRuleDetail';
import { HuntBanner } from './ViewRuleDetail/HuntBanner';

const RULE_DETAIL_TAB_KEY_MAP = {
  'configuration-details': 'Configuration Details',
  executions: 'Executions',
} as const;
const RULE_DETAIL_TAB_KEYS = Object.keys(RULE_DETAIL_TAB_KEY_MAP);

type RuleDetailTabKey = keyof typeof RULE_DETAIL_TAB_KEY_MAP;

const DEFAULT_RULE_DETAIL_TAB: RuleDetailTabKey = 'configuration-details';

const isRuleDetailTabKey = (value: string | null): value is RuleDetailTabKey =>
  value !== null && (RULE_DETAIL_TAB_KEYS as readonly string[]).includes(value);

export const ViewRuleDetailTabs = () => {
  const { selectedRuleName } = useListRulesContext();
  const {
    data: ruleDetail,
    isLoading,
    error,
    refetch,
  } = useFetchRuleDetail({
    name: selectedRuleName,
  });
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const activeTab = useMemo(() => {
    const tab = searchParams.get('tab');
    return isRuleDetailTabKey(tab) ? tab : DEFAULT_RULE_DETAIL_TAB;
  }, [searchParams]);

  const handleTabChange = useCallback(
    (key: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (key === DEFAULT_RULE_DETAIL_TAB) {
        params.delete('tab');
      } else if (isRuleDetailTabKey(key)) {
        params.set('tab', key);
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [pathname, router, searchParams],
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spin />
      </div>
    );
  }

  if (error && !ruleDetail) {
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
      {error && (
        <ReadErrorNotice
          title="This rule couldn't be read again, so it may be out of date"
          error={error}
          onRetry={() => void refetch()}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex flex-wrap items-baseline w-full min-w-0 gap-x-2 text-lg font-medium">
          <span className="shrink-0 whitespace-nowrap text-foreground/50 dark:text-dark-foreground/50">
            Rule Configuration:
          </span>{' '}
          <span className="min-w-0 wrap-anywhere">
            {ruleDetail.display_name}
          </span>
        </h4>
        <RuleDetailActionMenu rule={ruleDetail} disabled={!!error} />
      </div>
      <HuntBanner
        ruleName={selectedRuleName ?? ''}
        associatedHuntCount={ruleDetail.associated_hunt_count}
      />
      <Tabs
        className="-mt-3"
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          {
            key: 'configuration-details',
            label: RULE_DETAIL_TAB_KEY_MAP['configuration-details'],
            children: <ViewRuleDetail ruleDetail={ruleDetail} />,
          },
          {
            key: 'executions',
            label: RULE_DETAIL_TAB_KEY_MAP.executions,
            children: selectedRuleName && (
              <ExecutionsTab name={selectedRuleName} />
            ),
          },
        ]}
      />
    </div>
  );
};
