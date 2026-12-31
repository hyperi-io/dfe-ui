import { Table } from '@/core/components/Table';
import { ItemLink } from '@/RuleFeeds/components/ItemLink';
import { Unreachable } from '@/RuleFeeds/components/Unreachable';
import { FIT_TABLE } from '@/RuleFeeds/utils/table';
import { count, severity } from '@/RuleFeeds/utils/words';
import type { components } from '@repo/dfe-engine-types';

type Preview = components['schemas']['RuleGroupPreview'];

export const PreviewItems = ({
  feed,
  preview: { items, not_fetched, unreachable },
}: {
  feed: string;
  preview: Preview;
}) => (
  <div className="flex flex-col gap-2">
    <Unreachable files={unreachable} />
    <p className="m-0">
      {items.length === 0
        ? 'No rule matches.'
        : `${count(items.length)} ${items.length === 1 ? 'rule matches' : 'rules match'}.`}
    </p>
    {not_fetched.length > 0 && (
      <p className="m-0">Not in the feed: {not_fetched.join(', ')}</p>
    )}
    {items.length > 0 && (
      <Table
        {...FIT_TABLE}
        dataSource={items}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        columns={[
          {
            title: 'Rule',
            render: (_, row) => (
              <ItemLink feed={feed} item={row.id} title={row.title} />
            ),
          },
          { title: 'Severity', render: (_, row) => severity(row.level) },
          {
            title: 'Other feeds',
            render: (_, row) => row.also_in.join(', '),
          },
        ]}
      />
    )}
  </div>
);
