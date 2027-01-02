import { toPagerTotal } from '@/core/config/api/pagination';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { formatDateToString } from '@/core/helpers/date.helpers';
import { EngineDetail } from '@/RuleFeeds/components/EngineDetail';
import {
  FeedRow,
  FetchNow,
  RuleCount,
  type FeedRecord,
} from '@/RuleFeeds/components/FeedRow';
import { FromPack } from '@/RuleFeeds/components/FromPack';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { NarrowOnly } from '@/RuleFeeds/components/NarrowOnly';
import { Reading } from '@/RuleFeeds/components/Reading';
import { Unreachable } from '@/RuleFeeds/components/Unreachable';
import { FEED_PAGE, useFeeds } from '@/RuleFeeds/hooks/feeds';
import {
  ALREADY_RUNNING,
  fetchWords,
  runningElsewhere,
  scheduleWords,
  failureAdvice,
} from '@/RuleFeeds/utils/fetch';
import { FIT_TABLE } from '@/RuleFeeds/utils/table';
import { useState } from 'react';

const LastFetch = ({
  record: { feed, last_fetch },
}: {
  record: FeedRecord;
}) => {
  // The engine forgets each fetch when it restarts.
  if (!last_fetch) return 'Not fetched since the engine started';
  const { state, at, detail } = last_fetch;
  const elsewhere = runningElsewhere(detail);
  const failed = state === 'failed';

  return (
    <div className="max-w-80 min-w-28 wrap-anywhere whitespace-normal">
      <p className="m-0">{elsewhere ? ALREADY_RUNNING : fetchWords(state)}</p>
      <p className="m-0">{formatDateToString(at)}</p>
      {failed && <p className="m-0">{failureAdvice(feed.from, detail)}</p>}
      {failed && <EngineDetail text={detail} />}
      {!failed && detail && !elsewhere && (
        <p className="m-0 first-letter:uppercase">{detail}</p>
      )}
    </div>
  );
};

export const Feeds = () => {
  const [page, setPage] = useState(1);
  const feeds = useFeeds(page);
  const canReadRules = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.rule_groups_read,
  }).isAuthorized;

  const failed = feeds.error && (
    <LoadError
      what="the feeds"
      error={feeds.error}
      onRetry={() => void feeds.refetch()}
    />
  );
  if (!feeds.data) {
    return failed || <Reading failure={feeds.failureReason} />;
  }
  const { items, unreachable } = feeds.data;
  // Removing the last entry of a later page would leave nothing to page from.
  if (items.length === 0 && page > 1) setPage(page - 1);

  return (
    <div className="flex flex-col gap-2">
      {failed}
      <Unreachable files={unreachable} />
      <p className="m-0">
        A feed comes with a pack, or is added, changed and removed through the
        API or the dfe command line.
      </p>
      {items.length === 0 && page === 1 ? (
        !unreachable?.length && (
          <NotificationCard
            type="info"
            title="No feed yet"
            description="Once one is added, fetch it here."
          />
        )
      ) : (
        <Table<FeedRecord>
          {...FIT_TABLE}
          dataSource={items}
          rowKey="name"
          pagination={{
            current: page,
            pageSize: FEED_PAGE,
            total: toPagerTotal(feeds.data, page, FEED_PAGE),
            showSizeChanger: false,
            hideOnSinglePage: true,
            onChange: setPage,
          }}
          expandable={{
            expandedRowRender: (record) => <FeedRow record={record} />,
          }}
          // Keys keep each cell's state when a column is added or dropped.
          columns={[
            {
              title: 'Name',
              key: 'name',
              render: (_, { name, feed, pack }) => (
                <>
                  {name}
                  {pack && <FromPack pack={pack} />}
                  <NarrowOnly>{feed.type}</NarrowOnly>
                </>
              ),
            },
            {
              title: 'Type',
              key: 'type',
              responsive: ['lg'],
              render: (_, { feed }) => feed.type,
            },
            {
              title: 'Schedule',
              key: 'schedule',
              render: (_, { feed }) =>
                feed.enabled === false
                  ? 'Switched off'
                  : scheduleWords(feed.every ?? '24h'),
            },
            {
              title: 'Last fetch',
              key: 'last_fetch',
              render: (_, record) => <LastFetch record={record} />,
            },
            ...(canReadRules
              ? [
                  {
                    title: 'Rules',
                    key: 'rules',
                    align: 'right' as const,
                    render: (_: unknown, { name, revision }: FeedRecord) => (
                      <RuleCount name={name} revision={revision} />
                    ),
                  },
                ]
              : []),
            {
              title: 'Actions',
              key: 'actions',
              fixed: 'end',
              render: (_, record) => <FetchNow record={record} />,
            },
          ]}
        />
      )}
    </div>
  );
};
