'use client';

import { EmptyDetail } from '@/core/components/EmptyDetail';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { Tabs } from 'antd';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { AlertsConfigTab } from './AlertsConfigTab';
import { AssociatedRulesTab } from './AssociatedRulesTab';
import { ConfigurationDetailsTabContent } from './ConfigurationDetailsTabContent';
import { ExecutionsTab } from './ExecutionsTab';

const HUNT_DETAIL_TAB_KEY_MAP = {
  configuration: 'Configuration Details',
  alerts: 'Alert Destinations',
  executions: 'Executions',
  associatedRules: 'Associated Rules',
} as const;
const HUNT_DETAIL_TAB_KEYS = Object.keys(HUNT_DETAIL_TAB_KEY_MAP);

type HuntDetailTabKey = keyof typeof HUNT_DETAIL_TAB_KEY_MAP;

const DEFAULT_HUNT_DETAIL_TAB: HuntDetailTabKey = 'configuration';

const isHuntDetailTabKey = (value: string | null): value is HuntDetailTabKey =>
  value !== null && (HUNT_DETAIL_TAB_KEYS as readonly string[]).includes(value);

type ViewHuntDetailTabsProps = THuntDetailResponse & {
  selectedHuntName: string | null;
};

export const ViewHuntDetailTabs = ({
  selectedHuntName,
  ...huntDetailData
}: ViewHuntDetailTabsProps) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const canReadAlerts = useRbac({
    action: RbacProtected.rbacActions.alert_read,
  }).isAuthorized;

  const activeTab = useMemo(() => {
    const tab = searchParams.get('tab');
    const hidden = tab === 'alerts' && !canReadAlerts;
    return isHuntDetailTabKey(tab) && !hidden ? tab : DEFAULT_HUNT_DETAIL_TAB;
  }, [searchParams, canReadAlerts]);

  const handleTabChange = useCallback(
    (key: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (key === DEFAULT_HUNT_DETAIL_TAB) {
        params.delete('tab');
      } else if (isHuntDetailTabKey(key)) {
        params.set('tab', key);
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [pathname, router, searchParams],
  );

  if (!selectedHuntName) {
    return (
      <EmptyDetail
        title="No hunt selected"
        description="Select a hunt from the list to view its configuration."
      />
    );
  }

  return (
    <Tabs
      className="flex-1 min-h-0 -mt-3"
      activeKey={activeTab}
      onChange={handleTabChange}
      items={[
        {
          key: 'configuration',
          label: HUNT_DETAIL_TAB_KEY_MAP['configuration'],
          children: <ConfigurationDetailsTabContent {...huntDetailData} />,
        },
        ...(canReadAlerts
          ? [
              {
                key: 'alerts',
                label: HUNT_DETAIL_TAB_KEY_MAP['alerts'],
                children: (
                  <AlertsConfigTab
                    key={selectedHuntName}
                    huntName={selectedHuntName}
                  />
                ),
              },
            ]
          : []),
        {
          key: 'executions',
          label: HUNT_DETAIL_TAB_KEY_MAP['executions'],
          children: (
            <ExecutionsTab
              name={selectedHuntName}
              cron={huntDetailData.cron}
              hunt={huntDetailData}
            />
          ),
        },
        ...(huntDetailData.rules && huntDetailData.rules.length > 0
          ? [
              {
                key: 'associatedRules',
                label: HUNT_DETAIL_TAB_KEY_MAP['associatedRules'],
                children: <AssociatedRulesTab rules={huntDetailData.rules} />,
              },
            ]
          : []),
      ]}
    />
  );
};
