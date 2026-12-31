import {
  announceAwaitingReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { useBulkActionSources } from '@/core/hooks/useBulkActionSources';
import {
  TBulkActionSourcesRequestBody,
  TBulkActionSourcesResponse,
} from '@/core/hooks/useBulkActionSources/types';
import { App, Button } from 'antd';
import { partition } from 'lodash';
import { useState } from 'react';

export const BuildDeployTab = ({
  appliedSources,
  onAccepted,
  onSuccess,
}: {
  appliedSources: TBulkActionSourcesRequestBody['sources'];
  /** The sources a deploy took while it refused others. */
  onAccepted?: (names: string[]) => void;
  onSuccess?: (response?: TBulkActionSourcesResponse) => void;
}) => {
  const { notification } = App.useApp();
  const [refused, setRefused] = useState<Record<string, string>[]>([]);
  const [selectedSources, setSelectedSources] = useState<
    TBulkActionSourcesRequestBody['sources']
  >([]);
  const { mutate: bulkActionDeploy, isPending } = useBulkActionSources({
    onSuccess: (response) => {
      const held = response.awaiting_review ?? [];
      if (held.length > 0) {
        announceAwaitingReview(notification, reviewTitle(...held), {
          detail: REVIEW_DETAIL.sourceDeploy,
          review: response,
        });
      }
      if (response.succeeded?.length) {
        notification.success({
          title: `Deployments queued for ${response.succeeded.join(', ')}`,
          placement: 'bottomLeft',
        });
      }
      const failed = response.failed ?? [];
      setRefused(failed);
      if (failed.length === 0) {
        onSuccess?.(response);
        return;
      }
      // The drawer stays open on the refused ones, so a retry sends those alone.
      const names = new Set(failed.map((entry) => entry.name));
      const [again, accepted] = partition(selectedSources, ({ source }) =>
        names.has(source),
      );
      setSelectedSources(again);
      onAccepted?.(accepted.map((entry) => entry.source));
    },
    onError: (error) => {
      notification.error({
        title: error.message,
        placement: 'bottomLeft',
      });
    },
  });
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
          getCheckboxProps: () => ({ disabled: isPending }),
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
      {refused.length > 0 && (
        <NotificationCard
          type="error"
          title="Some sources were not deployed"
          description={refused
            .map((entry) => `${entry.name}: ${entry.message}`)
            .join('; ')}
        />
      )}
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-foreground/50 dark:text-foreground/50">
          {selectedSources.length} selected
        </span>
        <RbacProtected action={RbacProtected.rbacActions.source_deploy}>
          <RbacProtected.Unrestricted>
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
          </RbacProtected.Unrestricted>
          <RbacProtected.Restricted tooltip={{ show: true }}>
            <Button type="primary" disabled>
              Update Configurations
            </Button>
          </RbacProtected.Restricted>
        </RbacProtected>
      </div>
    </div>
  );
};
