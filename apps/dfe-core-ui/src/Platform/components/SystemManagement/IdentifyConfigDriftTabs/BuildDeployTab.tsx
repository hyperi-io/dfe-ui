import { announceAwaitingReview } from '@/core/components/AwaitingReview';
import { Table } from '@/core/components/Table';
import { useBulkActionSources } from '@/core/hooks/useBulkActionSources';
import {
  TBulkActionSourcesRequestBody,
  TBulkActionSourcesResponse,
} from '@/core/hooks/useBulkActionSources/types';
import { App, Button } from 'antd';
import type { NotificationInstance } from 'antd/es/notification/interface';
import { useState } from 'react';

/** The engine answers 202, so a source it accepted is queued and not yet live. */
const reportBulkDeploy = (
  notification: NotificationInstance,
  response: TBulkActionSourcesResponse,
) => {
  const { succeeded = [], awaiting_review: held = [], failed = [] } = response;
  const title = [
    [succeeded.length, 'queued to deploy'] as const,
    [held.length, 'waiting for review'] as const,
    [failed.length, 'failed'] as const,
  ]
    .filter(([count]) => count > 0)
    .map(([count, outcome]) => `${count} ${outcome}`)
    .join(', ');
  const failures = failed.length > 0 && (
    <ul className="m-0 list-none p-0">
      {failed.map(({ source, error }) => (
        <li key={source}>
          {source} failed: {error}
        </li>
      ))}
    </ul>
  );

  if (held.length > 0) {
    announceAwaitingReview(notification, title, {
      detail: `Nothing is applied yet for ${held.join(', ')}. The engine deploys each version once a reviewer accepts it.`,
      review: response,
      children: failures,
    });
  } else if (failures) {
    notification.warning({
      title,
      description: failures,
      placement: 'bottomLeft',
      duration: 0,
    });
  } else {
    notification.success({ title, placement: 'bottomLeft' });
  }
};

export const BuildDeployTab = ({
  appliedSources,
  onSuccess,
}: {
  appliedSources: TBulkActionSourcesRequestBody['sources'];
  onSuccess?: (response?: TBulkActionSourcesResponse) => void;
}) => {
  const { notification } = App.useApp();
  const { mutate: bulkActionDeploy, isPending } = useBulkActionSources({
    onSuccess: (response) => {
      reportBulkDeploy(notification, response);
      onSuccess?.(response);
    },
    onError: (error) => {
      notification.error({
        title: error.message,
        placement: 'bottomLeft',
      });
    },
  });
  const [selectedSources, setSelectedSources] = useState<
    TBulkActionSourcesRequestBody['sources']
  >([]);
  const columns = [
    {
      title: 'Source',
      dataIndex: 'source',
    },
    {
      title: 'Version to Apply',
      dataIndex: 'version',
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <Table<TBulkActionSourcesRequestBody['sources'][number]>
        rowKey="source"
        dataSource={appliedSources}
        columns={columns}
        rowSelection={{
          selectedRowKeys: selectedSources.map((source) => source.source),
          preserveSelectedRowKeys: true,
          onChange: (keys) => {
            const selectedKeys = new Set(keys.map(String));
            setSelectedSources(
              appliedSources.filter((source) =>
                selectedKeys.has(source.source),
              ),
            );
          },
        }}
      />
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-foreground/50 dark:text-foreground/50">
          {selectedSources.length} selected
        </span>
        <Button
          type="primary"
          loading={isPending}
          disabled={selectedSources.length === 0}
          onClick={() =>
            bulkActionDeploy({
              sources: selectedSources,
              dry_run: false,
              action: 'deploy',
            })
          }
        >
          Update Configurations
        </Button>
      </div>
    </div>
  );
};
