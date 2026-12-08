import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { NotificationCard } from '@/core/components/NotificationCard';
import { SimpleCollapse } from '@/core/components/SimpleCollapse';
import { formatEpochSecondsLocal } from '@/core/helpers/date.helpers';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { useFetchRuleExecutions } from '@/RulesV2/hooks/useFetchRuleExecutions';
import { TRuleExecutionItem } from '@/RulesV2/hooks/useFetchRuleExecutions/types';
import { IconAlertCircle, IconCurrencyDollar } from '@repo/dfe-icons';
import { Tooltip } from '@repo/dfe-shared-ui';
import { Button, Card, Spin, Tag } from 'antd';

const PAGE_SIZE = 50;

const STATUS_COLOUR: Record<string, string> = {
  completed: 'green',
  failed: 'red',
};

const formatDuration = (ms: number) =>
  ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;

const costLabel = ({ cost_estimate: cost }: TRuleExecutionItem) =>
  cost.estimated_rows === null || cost.estimated_rows === undefined
    ? 'Not measured'
    : `${cost.estimated_rows.toLocaleString()} rows in ${cost.window_minutes} min`;

export const ExecutionsTab = ({
  name,
  cron,
}: {
  name: string;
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
  } = useFetchRuleExecutions({ name, pageSize: PAGE_SIZE, cron });

  const { componentHeight } = useSetComponentHeight({ offset: 280 });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 w-full justify-center">
        <Spin /> <span className="sr-only">Loading rule executions...</span>
      </div>
    );
  }

  // A failed next page keeps the rows already loaded, and Load more turns into Retry.
  if (error && data.length === 0) {
    return (
      <NotificationCard
        type="error"
        title="Error loading rule executions"
        description={error.message}
      />
    );
  }

  if (data.length === 0) {
    return (
      <NotificationCard
        type="default"
        title="No executions found for this rule"
        description="This rule has not been executed yet."
      />
    );
  }

  return (
    <CustomScrollbar
      maxHeight={componentHeight}
      className="flex flex-col gap-3"
    >
      {data.map((execution) => (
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
              <span className="flex flex-wrap gap-2 min-w-0">
                <span className="text-foreground/50 dark:text-dark-foreground/50">
                  {execution.execution_id}
                </span>
                <p>
                  {execution.rows_returned} rows returned in{' '}
                  {formatDuration(execution.execution_time_ms)}
                </p>
              </span>
            </div>
            <span className="text-foreground/50 dark:text-dark-foreground/50 whitespace-nowrap">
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
      {error && (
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
            {error ? 'Retry' : 'Load more'}
          </Button>
        </div>
      )}
    </CustomScrollbar>
  );
};
