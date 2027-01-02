import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { SimpleCollapse } from '@/core/components/SimpleCollapse';
import { useHyperdxUrl } from '@/core/contexts/HyperdxContext';
import { formatEpochSecondsLocal } from '@/core/helpers/date.helpers';
import { useFetchSystemSettings } from '@/core/hooks/useFetchSystemSettings';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { useFetchHuntExecutions } from '@/Hunts/hooks/useFetchHuntExecutions';
import { THuntExecutionItem } from '@/Hunts/hooks/useFetchHuntExecutions/types';
import {
  detectionsHref,
  huntTargets,
  isDetectionsTable,
  type THuntTargets,
} from '@/Hunts/utils/detectionsHref';
import { IconAlertCircle, IconCurrencyDollar } from '@repo/dfe-icons';
import { Tooltip } from '@repo/dfe-shared-ui';
import { Button, Card, Spin, Tag } from 'antd';
import Link from 'next/link';

const PAGE_SIZE = 50;

const STATUS_COLOUR: Record<string, string> = {
  completed: 'green',
  failed: 'red',
};

const ALERT_TAG = {
  waiting: { color: 'gold', label: 'Alert waiting' },
  sent: { color: 'green', label: 'Alert sent' },
  failed: { color: 'red', label: 'Alert failed' },
} as const;

const AlertTag = ({
  alert: { state, tries, error, waiting_for, next_try_time },
}: {
  alert: NonNullable<THuntExecutionItem['alert']>;
}) => (
  <Tooltip
    trigger={['hover', 'focus']}
    title={
      <div className="flex flex-col break-words">
        <span>Tries: {tries}</span>
        {error && <span>Last error: {error}</span>}
        {/* Empty for a reader who may not see alerts. */}
        {Boolean(waiting_for?.length) && (
          <span>Waiting for: {waiting_for?.join(', ')}</span>
        )}
        {Boolean(next_try_time) && (
          <span>
            Next try: {formatEpochSecondsLocal(Number(next_try_time))}
          </span>
        )}
      </div>
    }
  >
    {/* Focusable, so the keyboard reaches what the tooltip says. */}
    <Tag tabIndex={0} color={ALERT_TAG[state].color}>
      {ALERT_TAG[state].label}
    </Tag>
  </Tooltip>
);

const formatDuration = (ms: number) =>
  ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;

const costLabel = ({ cost_estimate: cost }: THuntExecutionItem) =>
  cost.estimated_rows === null || cost.estimated_rows === undefined
    ? 'Not measured'
    : `${cost.estimated_rows.toLocaleString()} rows in ${cost.window_minutes} min`;

export const ExecutionsTab = ({
  name,
  cron,
  hunt,
}: {
  name: string;
  /** Where the hunt writes, which decides whether a run links to Detections. */
  hunt?: THuntTargets;
  /** The hunt's cron, so the list rereads as often as the hunt fires. */
  cron?: string | string[] | null;
}) => {
  const {
    data,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    refetch,
  } = useFetchHuntExecutions({ name, pageSize: PAGE_SIZE, cron });

  const { componentHeight } = useSetComponentHeight({ offset: 250 });
  const hyperdxUrl = useHyperdxUrl();
  const canSearch = useRbac({
    action: RbacProtected.rbacActions.dashboard_read,
  }).isAuthorized;
  const targets = huntTargets(hunt);
  const canReadSettings = useRbac({
    action: RbacProtected.rbacActions.system_read,
  }).isAuthorized;
  // Only a qualified table needs the data database to be told apart.
  const { data: settings } = useFetchSystemSettings({
    queryEnabled:
      canSearch &&
      canReadSettings &&
      targets.some((target) => target.includes('.')),
  });
  const writesDetections = targets.some((target) =>
    isDetectionsTable(target, settings?.clickhouse_data_database),
  );

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 w-full justify-center">
        <Spin /> <span className="sr-only">Loading hunt executions...</span>
      </div>
    );
  }

  // A failed read after the first keeps the rows already loaded.
  if (error && data.length === 0) {
    return (
      <NotificationCard
        type="error"
        title="Error loading hunt executions"
        description={error.message}
      />
    );
  }

  if (data.length === 0) {
    return (
      <NotificationCard
        type="default"
        title="No executions found for this hunt"
        description="This hunt has not been executed yet."
      />
    );
  }

  return (
    <CustomScrollbar
      maxHeight={componentHeight}
      className="flex flex-col gap-3"
    >
      {error && !isFetchNextPageError && (
        <ReadErrorNotice
          title="The executions couldn't be read again"
          error={error}
          onRetry={() => void refetch()}
        />
      )}
      {data.map((execution, index) => (
        <Card
          classNames={{ body: 'flex flex-col gap-2' }}
          size="small"
          key={execution.execution_id}
        >
          <div className="flex flex-wrap justify-between gap-2 w-full">
            <div className="flex flex-wrap gap-2 items-center min-w-0">
              <Tooltip title={`Cost Estimate: ${costLabel(execution)}`}>
                <Button
                  type="text"
                  size="small"
                  aria-label={`Cost Estimate: ${costLabel(execution)}`}
                  shape="circle"
                >
                  <IconCurrencyDollar />
                </Button>
              </Tooltip>
              <Tag color={STATUS_COLOUR[execution.status]}>
                {execution.status}
              </Tag>
              {execution.alert && <AlertTag alert={execution.alert} />}
              <span className="flex flex-wrap gap-2 min-w-0">
                <span className="text-foreground/50 dark:text-dark-foreground/50">
                  {execution.execution_id}
                </span>
                <p>
                  {execution.rows_returned} rows returned in{' '}
                  {formatDuration(execution.execution_time_ms)}
                </p>
                {hyperdxUrl &&
                  canSearch &&
                  writesDetections &&
                  execution.rows_returned > 0 && (
                    <Link
                      className="underline"
                      href={detectionsHref(name, data, index)}
                    >
                      View detections
                    </Link>
                  )}
              </span>
            </div>
            <span className="ml-auto text-foreground/50 dark:text-dark-foreground/50 whitespace-nowrap">
              {formatEpochSecondsLocal(execution.fire)}
            </span>
          </div>
          {execution.error && (
            <SimpleCollapse
              title={
                <span className="flex gap-2 items-center">
                  <IconAlertCircle /> Error detail
                </span>
              }
              className="border-none"
            >
              <pre className="text-error whitespace-pre-wrap">
                {execution.error}
              </pre>
            </SimpleCollapse>
          )}
        </Card>
      ))}
      {isFetchNextPageError && error && (
        <NotificationCard
          type="error"
          title="The next executions could not be loaded"
          description={error.message}
        />
      )}
      {hasNextPage && (
        <div className="flex justify-center">
          <Button
            htmlType="button"
            loading={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchNextPageError ? 'Retry' : 'Load more'}
          </Button>
        </div>
      )}
    </CustomScrollbar>
  );
};
