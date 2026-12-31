import {
  announceAwaitingReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { NotificationCard } from '@/core/components/NotificationCard';
import { Table } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { useApplyDefaults } from '@/Platform/hooks/system/useApplyDefaults';
import { TApplyDefaultsResponse } from '@/Platform/hooks/system/useApplyDefaults/types';
import { TDefaultsDriftSourceItem } from '@/Platform/hooks/system/useFetchInifniteDefaultDriftSources/types';
import { App, Button, Spin, Tag } from 'antd';
import { type RefObject, useState } from 'react';
import { ValueMove } from '@/core/components/ValueMove';

const NoDriftTag = () => {
  return (
    <span className="text-foreground/50 dark:text-dark-foreground/50">
      No drift
    </span>
  );
};
// The engine reads common-header/<name> and <name> as one header, so they compare equal.
export const asShown = (value: string | number | null) =>
  value?.toString().replace(/^common-header\//, '');

const DriftTag = ({
  value,
}: {
  value: TDefaultsDriftSourceItem['ttl_days'];
}) => {
  const shownDefault = asShown(value.default);
  // The deployed table can differ from the default while the stored value matches it.
  const live =
    value.live != null && asShown(value.live) !== shownDefault
      ? value.live
      : null;
  const shownCurrent = asShown(live ?? value.stored);
  if (shownCurrent === shownDefault) {
    return <NoDriftTag />;
  }
  const from = shownCurrent ?? 'none';
  const to = shownDefault ?? 'none';
  return (
    <span className="flex items-center gap-2">
      <Tag color="warning">Drift</Tag>
      <ValueMove from={from} to={to} label={`current ${from}, default ${to}`} />
    </span>
  );
};

export const ConfigDriftTab = ({
  onSuccess,
  defaultsDriftSources,
  loadMoreRef,
  isFetchingNextPage = false,
  loading = false,
  stale = false,
}: {
  onSuccess?: (response: TApplyDefaultsResponse) => void;
  defaultsDriftSources: TDefaultsDriftSourceItem[];
  /** The element whose arrival in view fetches the next page; the table has no pager of its own. */
  loadMoreRef?: RefObject<HTMLDivElement | null>;
  isFetchingNextPage?: boolean;
  /** The rows are the last search's, until this one answers. */
  loading?: boolean;
  /** The rows couldn't be read again. */
  stale?: boolean;
}) => {
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const { notification } = App.useApp();

  const {
    mutate: applyDefaults,
    isPending,
    error: applyError,
  } = useApplyDefaults({
    onSuccess: (response) => {
      setSelectedSources([]);
      const held = response.awaiting_review ?? [];
      if (held.length > 0) {
        announceAwaitingReview(notification, reviewTitle(...held), {
          detail: REVIEW_DETAIL.defaultsApply,
          review: response,
        });
      }
      onSuccess?.(response);
    },
  });

  const columns = [
    {
      title: 'Source',
      dataIndex: 'source',
      render: (source: string, record: TDefaultsDriftSourceItem) => {
        if (!record.core) {
          return source;
        }

        return (
          <span className="flex items-center gap-2">
            {source}
            <Tooltip title="Engine-owned sources cannot have defaults applied">
              <Tag>Core</Tag>
            </Tooltip>
          </span>
        );
      },
    },
    {
      title: 'TTL Days',
      dataIndex: 'ttl_days',
      render: (value: TDefaultsDriftSourceItem['ttl_days']) => (
        <DriftTag value={value} />
      ),
    },
    {
      title: 'Engine',
      dataIndex: 'engine',
      render: (value: TDefaultsDriftSourceItem['engine']) => (
        <DriftTag value={value} />
      ),
    },
    {
      title: 'Common Header Type',
      dataIndex: 'common_header_type',
      render: (value: TDefaultsDriftSourceItem['common_header_type']) => (
        <DriftTag value={value} />
      ),
    },
    {
      title: 'Common Header Version',
      dataIndex: 'common_header_version',
      render: (value: TDefaultsDriftSourceItem['common_header_version']) => (
        <DriftTag value={value} />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Table<TDefaultsDriftSourceItem>
        rowKey="source"
        dataSource={defaultsDriftSources}
        columns={columns}
        loading={loading}
        rowSelection={{
          selectedRowKeys: selectedSources,
          preserveSelectedRowKeys: true,
          getCheckboxProps: (record) => ({
            disabled: record.core || loading || stale,
          }),
          onChange: (keys) => {
            const coreSources = new Set(
              (defaultsDriftSources ?? [])
                .filter((item) => item.core)
                .map((item) => item.source),
            );
            setSelectedSources(
              keys.map(String).filter((key) => !coreSources.has(key)),
            );
          },
        }}
      />
      <div ref={loadMoreRef} className="h-4 flex justify-center">
        {isFetchingNextPage && <Spin size="small" />}
      </div>
      {applyError && (
        <NotificationCard type="error" title={applyError?.message} />
      )}
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-foreground/50 dark:text-dark-foreground/50">
          {selectedSources.length} selected
        </span>
        <Button
          type="primary"
          loading={isPending}
          disabled={selectedSources.length === 0 || loading || stale}
          onClick={() => applyDefaults({ sources: selectedSources })}
        >
          Update Configurations
        </Button>
      </div>
    </div>
  );
};
