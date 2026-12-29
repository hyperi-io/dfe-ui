import { NotificationCard } from '@/core/components/NotificationCard';
import { Table } from '@/core/components/Table';
import { formatDateToString } from '@/core/helpers/date.helpers';
import {
  FeedRow,
  FetchNow,
  RuleCount,
  type FeedRecord,
} from '@/RuleFeeds/components/FeedRow';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { Unreachable } from '@/RuleFeeds/components/Unreachable';
import { FEED_PAGE, useFeeds } from '@/RuleFeeds/hooks/feeds';
import { fetchWords } from '@/RuleFeeds/utils/fetch';
import { Spin } from 'antd';
import { useState } from 'react';

const LastFetch = ({ record: { last_fetch } }: { record: FeedRecord }) =>
  last_fetch ? (
    <>
      <p className="m-0">{fetchWords(last_fetch.state)}</p>
      <p className="m-0">{formatDateToString(last_fetch.at)}</p>
      {last_fetch.detail && <p className="m-0">{last_fetch.detail}</p>}
    </>
  ) : (
    'No fetch run by this engine yet'
  );

export const Feeds = () => {
  const [page, setPage] = useState(1);
  const feeds = useFeeds(page);

  if (feeds.error) {
    return <LoadError what="the feeds" error={feeds.error} />;
  }
  if (!feeds.data) return <Spin />;
  const { items, total_size, unreachable } = feeds.data;
  // Removing the last entry of a later page would leave nothing to page from.
  if (items.length === 0 && page > 1) setPage(page - 1);

  return (
    <div className="flex flex-col gap-2">
      <Unreachable files={unreachable} />
      {items.length === 0 && page === 1 ? (
        !unreachable?.length && (
          <NotificationCard
            type="info"
            title="No feed yet"
            description="Add a feed with the API or the dfe command line, then fetch it here."
          />
        )
      ) : (
        <Table<FeedRecord>
          dataSource={items}
          rowKey="name"
          pagination={{
            current: page,
            pageSize: FEED_PAGE,
            total: total_size ?? items.length,
            showSizeChanger: false,
            hideOnSinglePage: true,
            onChange: setPage,
          }}
          expandable={{
            expandedRowRender: (record) => <FeedRow record={record} />,
          }}
          columns={[
            { title: 'Name', dataIndex: 'name' },
            { title: 'Type', render: (_, { feed }) => feed.type },
            {
              title: 'Schedule',
              render: (_, { feed }) =>
                feed.enabled === false
                  ? 'Switched off'
                  : `Every ${feed.every ?? '24h'}`,
            },
            {
              title: 'Last fetch',
              render: (_, record) => <LastFetch record={record} />,
            },
            {
              title: 'Rules',
              align: 'right',
              render: (_, record) => <RuleCount name={record.name} />,
            },
            {
              title: 'Actions',
              render: (_, record) => <FetchNow record={record} />,
            },
          ]}
        />
      )}
    </div>
  );
};
