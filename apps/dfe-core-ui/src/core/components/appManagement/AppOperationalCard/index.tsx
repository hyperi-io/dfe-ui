'use client';

import { useFetchAppMetrics } from '@/core/hooks/apps/operations/useFetchAppMetrics';
import { useFetchAppResourceSeries } from '@/core/hooks/apps/operations/useFetchAppResourceSeries';
import { TAppResourceBucket } from '@/core/hooks/apps/operations/useFetchAppResourceSeries/types';
import { useFetchAppStatus } from '@/core/hooks/apps/operations/useFetchAppStatus';
import { useFetchAppTotals } from '@/core/hooks/apps/operations/useFetchAppTotals';
import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { SectionCard } from '@/core/components/SectionCard';
import { Table } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useHyperdxUrl } from '@/core/contexts/HyperdxContext';
import { formatEpochSecondsLocal } from '@/core/helpers/date.helpers';
import { formatBytes } from '@/core/helpers/format.helpers';
import { IconChevronDown } from '@repo/dfe-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Dropdown, Spin, Tag } from 'antd';
import Link from 'next/link';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ArgoSyncStatus } from './ArgoSyncStatus';
import {
  CPU_SECONDS,
  describeMetric,
  formatCpuUsed,
  formatDuration,
  formatRange,
  formatRate,
  formatReading,
  formatResourceName,
  formatResourceValue,
  formatTotal,
  formatWindow,
  MEMORY_LIMIT,
  MEMORY_USAGE,
  START_TIME,
} from './formatMetric';

const HOUR_SECONDS = 3600;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const RANGE_PRESETS = [
  HOUR_SECONDS,
  6 * HOUR_SECONDS,
  DAY_SECONDS,
  7 * DAY_SECONDS,
  30 * DAY_SECONDS,
];
// The engine reads 0 as everything the gauge table still holds
const WHOLE_RETENTION = 0;
// The engine reads 0 as one bucket over the whole range
const ONE_BUCKET = 0;
// Fits "0.033 cores" and "805.31 MB" with room to spare
const VALUE_COLUMN_WIDTH = 160;
// Three value columns and a readable metric name
const TABLE_MIN_WIDTH = 3 * VALUE_COLUMN_WIDTH + 160;
// Apps report about once a minute, so faster gains nothing
const LIVE_REFRESH_MS = 30_000;

// Shown in totals, the memory row or uptime rather than as current readings
const SHOWN_ELSEWHERE = new Set([CPU_SECONDS, MEMORY_LIMIT, START_TIME]);

const rangeOptions = (retentionSeconds?: number | null) => [
  ...RANGE_PRESETS.filter(
    (seconds) => retentionSeconds == null || seconds < retentionSeconds,
  ).map((seconds) => ({ label: formatRange(seconds), value: seconds })),
  {
    label: retentionSeconds ? formatRange(retentionSeconds) : 'All Time',
    value: WHOLE_RETENTION,
  },
];

/** The range option in effect, the whole retention past a short one as the engine clamps. */
const shownRange = ({
  rangeSeconds,
  retentionSeconds,
}: {
  rangeSeconds: number;
  retentionSeconds?: number | null;
}) => {
  const options = rangeOptions(retentionSeconds);
  return (
    options.find((option) => option.value === rangeSeconds) ??
    options[options.length - 1]
  );
};

const renderResource = (value: number, row: TAppResourceBucket) =>
  formatResourceValue(row.metric, value);

// Only platform users get the otel_logs source, as ClickHouse allows
// The filter ticks the component in Search's ServiceName facet
const logsHref = (telemetryName: string) =>
  `/observe/search?${new URLSearchParams({
    filters: JSON.stringify([
      { type: 'sql', condition: `ServiceName IN ('${telemetryName}')` },
    ]),
    source: 'otel_logs',
  }).toString()}`;

/** Null is an app that emits no scalo telemetry, or one the engine could not read. */
const ReportingTag = ({
  reporting,
  unavailable,
}: {
  reporting?: boolean | null;
  unavailable?: string | null;
}) => {
  if (unavailable) {
    return (
      <Tooltip title={unavailable}>
        <Tag color="orange">telemetry unavailable</Tag>
      </Tooltip>
    );
  }
  if (reporting === null) return <Tag>no telemetry</Tag>;
  return reporting ? (
    <Tag color="green">reporting</Tag>
  ) : (
    <Tag color="red">not reporting</Tag>
  );
};

type TMetricTag = { description?: string; key: string; text: string };

const byText = (a: TMetricTag, b: TMetricTag) => a.text.localeCompare(b.text);

/** One section of tags, each describing its metric on hover. */
const MetricTags = ({
  items,
  title,
}: {
  items: TMetricTag[];
  title: string;
}) => (
  <div>
    <h3 className="mb-1 text-sm font-semibold">{title}</h3>
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item.key}>
          <Tooltip title={item.description}>
            <Tag>{item.text}</Tag>
          </Tooltip>
        </li>
      ))}
    </ul>
  </div>
);

// Reads as header text, the range a menu in place of a form field
const rangeTitle = ({
  heading,
  onChange,
  rangeSeconds,
  retentionSeconds,
}: {
  heading: string;
  onChange: (seconds: number) => void;
  rangeSeconds: number;
  retentionSeconds?: number | null;
}) => {
  const options = rangeOptions(retentionSeconds);
  const shown = shownRange({ rangeSeconds, retentionSeconds }).value;
  return (
    <span className="inline-flex items-center gap-2">
      {heading}
      <Dropdown
        trigger={['click']}
        menu={{
          items: options.map((option) => ({
            key: String(option.value),
            label: option.label,
          })),
          selectable: true,
          selectedKeys: [String(shown)],
          onClick: ({ key }) => onChange(Number(key)),
        }}
      >
        <button
          type="button"
          aria-label={`${heading} range`}
          className="bg-foreground/10 dark:bg-dark-foreground/10 hover:bg-foreground/5 dark:hover:bg-dark-foreground/5 inline-flex cursor-pointer items-center gap-0.5 rounded-md px-2 py-1 text-xs font-normal"
        >
          {options.find((option) => option.value === shown)?.label}
          <IconChevronDown className="h-3.5 w-3.5" />
        </button>
      </Dropdown>
    </span>
  );
};

// Usage is two reads, so the notice names the part that failed.
const unreadTitle = ({
  seriesError,
  totalsError,
  hasSeries,
  hasTotals,
}: {
  seriesError: Error | null;
  totalsError: Error | null;
  hasSeries: boolean;
  hasTotals: boolean;
}) => {
  if ((seriesError && hasSeries) || (totalsError && hasTotals)) {
    return 'Showing the last usage read';
  }
  if (seriesError && totalsError) return 'Usage is not available';
  return seriesError
    ? 'Resources are not available'
    : 'Totals are not available';
};

// The memory limit and the CPU time over the range sit beside their rows
const resourceColumns = ({
  cpuTotal,
  memoryLimit,
  title,
}: {
  cpuTotal?: number;
  memoryLimit?: number;
  title: ReactNode;
}) => [
  {
    title,
    dataIndex: 'metric',
    key: 'metric',
    render: (metric: string) => {
      if (metric === MEMORY_USAGE && memoryLimit !== undefined) {
        return `${formatResourceName(metric)} (limit ${formatBytes(memoryLimit)})`;
      }
      if (metric === CPU_SECONDS && cpuTotal !== undefined) {
        return `${formatResourceName(metric)} (${formatDuration(cpuTotal)} total)`;
      }
      return formatResourceName(metric);
    },
  },
  {
    title: 'Average',
    dataIndex: 'average',
    key: 'average',
    render: renderResource,
    width: VALUE_COLUMN_WIDTH,
  },
  {
    title: 'p95',
    dataIndex: 'p95',
    key: 'p95',
    render: renderResource,
    width: VALUE_COLUMN_WIDTH,
  },
  {
    title: 'Peak',
    dataIndex: 'maximum',
    key: 'maximum',
    render: renderResource,
    width: VALUE_COLUMN_WIDTH,
  },
];

/**
 * What the instance is actually doing: reporting or not, throughput, and the
 * CPU and memory it used over a chosen range.
 *
 * The resource summary sits here rather than on its own page because it is
 * what tells you whether the vertical dials are set anywhere near reality.
 */
export const AppOperationalCard = ({
  service,
  instance,
  live = false,
  process,
  settingsHref,
}: {
  service: string;
  instance: string;
  /** Refetch every 30s, for the card on screen. */
  live?: boolean;
  /** One of the engine's own processes, read instead of the instance. */
  process?: string;
  /** Where this component's scaling and settings are edited. */
  settingsHref?: string;
}) => {
  const [rangeSeconds, setRangeSeconds] = useState(HOUR_SECONDS);
  const hyperdxUrl = useHyperdxUrl();
  const refetchInterval = live ? LIVE_REFRESH_MS : false;
  const { data: status, error: statusError } = useFetchAppStatus({
    service,
    instance,
    process,
    refetchInterval,
    startPollInterval: LIVE_REFRESH_MS,
  });
  const { data: metrics, error: metricsError } = useFetchAppMetrics({
    service,
    instance,
    process,
    refetchInterval,
  });
  const {
    data: series,
    error: seriesError,
    isPlaceholderData: isOldSeries,
  } = useFetchAppResourceSeries({
    service,
    instance,
    process,
    windowSeconds: rangeSeconds,
    bucketSeconds: ONE_BUCKET,
    refetchInterval,
  });
  const {
    data: counted,
    error: totalsError,
    isPlaceholderData: isOldTotals,
  } = useFetchAppTotals({
    service,
    instance,
    process,
    windowSeconds: rangeSeconds,
    refetchInterval,
  });

  // Only the status is polled during a start, so the other reads are stale when it ends.
  const queryClient = useQueryClient();
  const starting = Boolean(status?.start_command);
  const wasStarting = useRef(starting);
  useEffect(() => {
    if (wasStarting.current && !starting) {
      // The key with no instance is the prefix of the metrics, series and totals.
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.apps.metrics(),
      });
    }
    wasStarting.current = starting;
  }, [queryClient, starting]);

  const retry = () => {
    for (const queryKey of [
      QUERY_KEYS.apps.status(),
      QUERY_KEYS.apps.metrics(),
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
  const retryButton = <Button onClick={retry}>Try again</Button>;

  // The engine answers 503 when it cannot reach the telemetry store. That is
  // "we do not know", not "the app is down", and it must not read as the
  // latter.
  if (statusError && !status) {
    return (
      <SectionCard title="Status">
        <NotificationCard
          type="info"
          title="Telemetry is not available"
          description={statusError.message}
          action={retryButton}
        />
      </SectionCard>
    );
  }

  // Also covers a first read paused offline, which is not yet an answer.
  if (!status) {
    return (
      <SectionCard title="Status">
        <Spin size="small" />
      </SectionCard>
    );
  }

  const gauges = metrics?.gauges ?? {};
  // Each read's last range would show as the newly picked one's.
  const shownTotals = isOldTotals ? undefined : counted?.totals;
  const resourceRows = (isOldSeries ? [] : (series?.buckets ?? []))
    .filter((row) => row.metric !== MEMORY_LIMIT)
    .sort((a, b) =>
      formatResourceName(a.metric).localeCompare(formatResourceName(b.metric)),
    );
  const cpuTotal = shownTotals?.[CPU_SECONDS];
  // CPU time rides on its table row, as a tag only where the table has none
  const cpuInTable = resourceRows.some((row) => row.metric === CPU_SECONDS);
  const totals = Object.entries(shownTotals ?? {})
    .filter(([name]) => !(name === CPU_SECONDS && cpuInTable))
    .map(([name, value]) => ({
      description: describeMetric(name),
      key: name,
      text:
        name === CPU_SECONDS ? formatCpuUsed(value) : formatTotal(name, value),
    }))
    .sort(byText);
  const throughput = Object.entries(metrics?.rates ?? {})
    .map(([name, value]) => ({
      description: describeMetric(name),
      key: name,
      text: formatRate(name, value),
    }))
    .sort(byText);
  const readings = Object.entries(gauges)
    .filter(([name]) => !SHOWN_ELSEWHERE.has(name))
    .map(([name, value]) => ({
      description: describeMetric(name),
      key: name,
      text: formatReading(
        name,
        value,
        name === MEMORY_USAGE ? gauges[MEMORY_LIMIT] : undefined,
      ),
    }))
    .sort(byText);
  const startTime = status?.started_epoch ?? gauges[START_TIME];
  const uptime = status?.uptime_seconds;
  const usageError = seriesError ?? totalsError;
  const usageMessages = [
    ...new Set([seriesError?.message, totalsError?.message].filter(Boolean)),
  ].join('. ');
  const isChangingRange = isOldSeries || isOldTotals;
  const hasStopped = status?.last_seen_epoch != null;
  // An empty range is only known once both reads have answered
  const nothingReported =
    series && counted && totals.length === 0 && resourceRows.length === 0;

  return (
    <>
      <SectionCard title="Status">
        {statusError && (
          <NotificationCard
            type="info"
            title="Showing the last status read"
            description={statusError.message}
            action={retryButton}
          />
        )}
        <p className="text-foreground/60 dark:text-dark-foreground/60 text-sm">
          {`Telemetry name: ${status.telemetry_name ?? '-'}`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ReportingTag
            reporting={status?.reporting}
            unavailable={status?.telemetry_unavailable}
          />
          <Tooltip
            title={
              startTime == null
                ? undefined
                : `Started ${formatEpochSecondsLocal(startTime)}`
            }
          >
            <Tag>
              Uptime {uptime == null ? 'unknown' : formatDuration(uptime)}
            </Tag>
          </Tooltip>
          {hyperdxUrl && status.telemetry_name && (
            <RbacProtected action={RbacProtected.rbacActions.dashboard_read}>
              <RbacProtected.Unrestricted>
                <Link href={logsHref(status.telemetry_name)}>
                  <Tag className="cursor-pointer hover:underline">
                    View Logs
                  </Tag>
                </Link>
              </RbacProtected.Unrestricted>
            </RbacProtected>
          )}
          {settingsHref && (
            <RbacProtected action={RbacProtected.rbacActions.helmvars_read}>
              <RbacProtected.Unrestricted>
                <Link href={settingsHref}>
                  <Tag className="cursor-pointer hover:underline">Settings</Tag>
                </Link>
              </RbacProtected.Unrestricted>
            </RbacProtected>
          )}
        </div>
        <ArgoSyncStatus sync={status?.sync} />
        {status?.start_command && (
          <NotificationCard
            type="info"
            title={
              hasStopped
                ? 'This instance has stopped reporting'
                : 'Nothing is reporting from this instance yet'
            }
            description={
              hasStopped
                ? "If its container isn't running, start it again with this command where your Compose stack is installed. It shows as reporting about a minute after it starts."
                : "Its config is written. If its container isn't running, start it with this command where your Compose stack is installed. It shows as reporting about a minute after it starts."
            }
          >
            <CopyCodeBlock code={status.start_command} />
          </NotificationCard>
        )}
      </SectionCard>

      <SectionCard title="Metrics">
        {metricsError && (
          <NotificationCard
            type="info"
            variant="subtle"
            title={
              metrics
                ? 'Showing the last metrics read'
                : 'Metrics are not available'
            }
            description={metricsError.message}
            action={retryButton}
          />
        )}

        {metrics && throughput.length > 0 && (
          <MetricTags
            items={throughput}
            title={`Throughput (Last ${formatWindow(metrics.window_seconds)})`}
          />
        )}

        {readings.length > 0 && (
          <MetricTags items={readings} title="Current Readings" />
        )}
      </SectionCard>

      <SectionCard
        title={rangeTitle({
          heading: 'Usage',
          onChange: setRangeSeconds,
          rangeSeconds,
          retentionSeconds: series?.retention_seconds,
        })}
      >
        {usageError && (
          <NotificationCard
            type="info"
            variant="subtle"
            title={unreadTitle({
              seriesError,
              totalsError,
              hasSeries: !!series,
              hasTotals: !!counted,
            })}
            description={usageMessages}
            action={retryButton}
          />
        )}

        {isChangingRange && <Spin size="small" />}

        {totals.length > 0 && <MetricTags items={totals} title="Totals" />}

        {resourceRows.length > 0 && (
          <div>
            <Table
              rowKey="metric"
              columns={resourceColumns({
                cpuTotal,
                memoryLimit: gauges[MEMORY_LIMIT],
                title: 'Resources',
              })}
              dataSource={resourceRows}
              // Fixed columns hold still as values and the range change
              tableLayout="fixed"
              // A narrow pane scrolls sideways rather than cutting the values off
              scroll={{ x: TABLE_MIN_WIDTH }}
            />
          </div>
        )}

        {!usageError && !isChangingRange && nothingReported && (
          <p className="text-foreground/60 dark:text-dark-foreground/60 text-sm">
            Nothing reported in this range
          </p>
        )}
      </SectionCard>
    </>
  );
};
