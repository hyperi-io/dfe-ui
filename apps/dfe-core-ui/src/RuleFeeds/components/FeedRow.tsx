import { toPagerTotal } from '@/core/config/api/pagination';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import { formatDateToString } from '@/core/helpers/date.helpers';
import { ItemLink } from '@/RuleFeeds/components/ItemLink';
import { EngineDetail } from '@/RuleFeeds/components/EngineDetail';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { Unreachable } from '@/RuleFeeds/components/Unreachable';
import { WriteProblem } from '@/RuleFeeds/components/WriteProblem';
import { ITEM_PAGE, useFeedItems, useSyncFeed } from '@/RuleFeeds/hooks/feeds';
import {
  ALREADY_RUNNING,
  runningElsewhere,
  failureAdvice,
  fetchWords,
  problemWords,
  syncOutcome,
} from '@/RuleFeeds/utils/fetch';
import { count, isWebLink, severity } from '@/RuleFeeds/utils/words';
import type { components } from '@repo/dfe-engine-types';
import { Button, Spin } from 'antd';
import { useCallback, useState } from 'react';

export type FeedRecord = components['schemas']['FeedResponse'];

export const RuleCount = ({
  name,
  revision,
}: {
  name: string;
  revision?: string | null;
}) => {
  const found = useFeedItems(name, 1, {
    size: 1,
    revision: revision ?? undefined,
  });

  if (found.data) {
    const { total_size, next_page_token, items } = found.data;
    // One rule is asked for, so a next page with no total means there are more.
    const total =
      total_size == null && next_page_token ? (
        <span title="The engine gave no total, and this feed has more than one rule.">
          Unknown
        </span>
      ) : (
        count(total_size ?? items.length)
      );
    return (
      <>
        {total}
        {found.error && (
          <span title={found.error.message}>{" (couldn't be read again)"}</span>
        )}
      </>
    );
  }
  if (found.error) return <span title={found.error.message}>Unknown</span>;
  return <Spin size="small" />;
};

/** Fetch now, and the confirmation a held fetch needs. */
export const FetchNow = ({ record }: { record: FeedRecord }) => {
  const { name, feed, last_fetch } = record;
  const canWatch = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.task_read,
  }).isAuthorized;
  const sync = useSyncFeed(name, canWatch);
  // The hold being read, which a later read of the feed must not replace.
  const [reviewing, setReviewing] = useState<typeof last_fetch>(null);
  const [confirming, setConfirming] = useState(false);
  const [scrolls, setScrolls] = useState(false);
  // A stable ref, so the list is measured once, as it mounts.
  const measure = useCallback((list: HTMLUListElement | null) => {
    if (list) setScrolls(list.scrollHeight > list.clientHeight);
  }, []);
  const administered = useAdministeredOrg();
  const canWrite =
    RbacProtected.useRbac({ action: RbacProtected.rbacActions.feeds_write })
      .isAuthorized && !administered;
  const blocked = !canWrite || feed.enabled === false;
  const held = last_fetch?.state === 'held' ? last_fetch : null;
  const came = sync.done && syncOutcome(sync.done, sync.confirmed);
  // A fetch that was busy elsewhere is old news once the feed reads otherwise.
  const outcome =
    came?.words === ALREADY_RUNNING && !runningElsewhere(last_fetch?.detail)
      ? undefined
      : came;
  // The last fetch column already gives this failure's advice and detail.
  const recorded =
    last_fetch?.state === 'failed' && outcome?.detail === last_fetch.detail;

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        size="small"
        disabled={blocked}
        loading={sync.running}
        aria-label={`Fetch ${name} now`}
        onClick={() => sync.start(undefined)}
      >
        Fetch now
      </Button>
      {held?.stops_hash && (
        <Button
          size="small"
          type="primary"
          disabled={blocked || sync.running}
          aria-label={`Review the held fetch of ${name}`}
          onClick={() => {
            setReviewing(held);
            setConfirming(true);
          }}
        >
          Review held fetch
        </Button>
      )}
      <WriteProblem error={sync.error} />
      {sync.unread && (
        <LoadError
          what="how the fetch is going"
          error={sync.unread}
          onRetry={sync.reread}
        />
      )}
      {sync.unwatched && (
        <p role="status" className="m-0 max-w-48 whitespace-normal">
          Fetch started. Your role does not allow reading its progress.
        </p>
      )}
      {outcome && (
        <div
          role={outcome.failed ? 'alert' : 'status'}
          className="max-w-48 whitespace-normal"
        >
          <p className="m-0">
            {!outcome.failed && outcome.words}
            {outcome.failed &&
              (recorded
                ? fetchWords('failed')
                : failureAdvice(feed.from, outcome.detail))}
          </p>
          {outcome.failed && !recorded && (
            <EngineDetail text={outcome.detail} />
          )}
        </div>
      )}
      <Modal
        title={`Confirm the fetch of ${name}`}
        open={confirming}
        onCancel={() => setConfirming(false)}
        footer={null}
        destroyOnHidden
      >
        <p>
          This fetch would stop {count(reviewing?.stops?.length ?? 0)} running
          rules:
        </p>
        <ul ref={measure} className="max-h-60 overflow-auto">
          {reviewing?.stops?.map((rule) => (
            <li key={rule}>{reviewing.stops_titles?.[rule] || rule}</li>
          ))}
        </ul>
        {scrolls && (
          <p>
            {count(reviewing?.stops?.length ?? 0)} rules, scroll for the rest.
          </p>
        )}
        <p>
          They stop, and run again if a later fetch brings them back, unless
          they then match too much.
        </p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setConfirming(false)}>Cancel</Button>
          <Button
            type="primary"
            danger
            disabled={blocked}
            onClick={() => {
              sync.start(reviewing?.stops_hash);
              setConfirming(false);
            }}
          >
            Fetch and stop them
          </Button>
        </div>
      </Modal>
    </div>
  );
};

const Items = ({
  name,
  revision,
}: {
  name: string;
  revision?: string | null;
}) => {
  const [page, setPage] = useState(1);
  const found = useFeedItems(name, page, { revision: revision ?? undefined });

  const failed = found.error && (
    <LoadError
      what={`the rules of ${name}`}
      error={found.error}
      onRetry={() => void found.refetch()}
    />
  );
  if (!found.data) return failed || <Spin />;
  const { items, unreachable } = found.data;
  // A fetch can leave fewer rules than the page being read starts at.
  if (items.length === 0 && page > 1) setPage(page - 1);

  // Ant Design indents a table that is its parent's only child in an expanded row.
  return (
    <>
      {failed}
      <Unreachable files={unreachable} />
      {items.length === 0 && page === 1 ? (
        !unreachable?.length && (
          <p className="m-0">No rules yet. Fetch the feed to bring them in.</p>
        )
      ) : (
        <Table
          dataSource={items}
          pagination={{
            current: page,
            pageSize: ITEM_PAGE,
            total: toPagerTotal(found.data, page, ITEM_PAGE),
            showSizeChanger: false,
            hideOnSinglePage: true,
            onChange: setPage,
          }}
          columns={[
            {
              title: 'Rule',
              render: (_, row) => (
                <ItemLink feed={name} item={row.id} title={row.title} />
              ),
            },
            { title: 'Severity', render: (_, row) => severity(row.level) },
            { title: 'Groups', render: (_, row) => row.groups.join(', ') },
            {
              title: 'Notes',
              render: (_, row) =>
                [
                  row.off && 'Turned off',
                  row.edited && 'Edited',
                  row.dropped && 'No longer in the feed',
                ]
                  .filter(Boolean)
                  .join(', '),
            },
          ]}
        />
      )}
    </>
  );
};

/** What the last fetch left behind, and the feed's rules. */
export const FeedRow = ({ record }: { record: FeedRecord }) => {
  const {
    name,
    feed,
    revision,
    problems = [],
    waiting_branch,
    waiting_since,
    sources_without_rules,
    last_fetch,
  } = record;
  const without = Object.entries(sources_without_rules ?? {});
  const canReadRules = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.rule_groups_read,
  }).isAuthorized;

  return (
    <div className="flex flex-col gap-2">
      <p className="m-0">
        From {feed.location}
        {feed.from === 'git' && feed.branch && `, branch ${feed.branch}`}
        {feed.subdir && `, directory ${feed.subdir}`}
        {revision && (
          <>
            , revision{' '}
            <Tooltip title={revision}>
              <span>{revision.slice(0, 12)}</span>
            </Tooltip>
          </>
        )}
      </p>
      {waiting_branch && (
        <p className="m-0">
          The next fetch waits for the review on branch {waiting_branch}
          {waiting_since && ` (since ${formatDateToString(waiting_since)})`}.
        </p>
      )}
      {last_fetch?.pr_url && isWebLink(last_fetch.pr_url) && (
        <a
          href={last_fetch.pr_url}
          target="_blank"
          rel="noopener noreferrer"
          className="dark:text-link"
        >
          Open the review request
        </a>
      )}
      {problems.length > 0 && (
        <div>
          <p className="m-0 font-medium">The last fetch could not take</p>
          <ul className="m-0 max-w-[48rem] break-words whitespace-normal">
            {problems.map((problem) => {
              const { words, detail } = problemWords(problem);
              return (
                <li key={problem} className="mb-1">
                  {words}
                  <EngineDetail text={detail} />
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {without.length > 0 && (
        <div>
          <p className="m-0 font-medium">Sources that get no rules</p>
          <ul className="m-0 max-w-[48rem] break-words whitespace-normal">
            {without.map(([source, why]) => (
              <li key={source}>
                {source}: {why}
              </li>
            ))}
          </ul>
        </div>
      )}
      {canReadRules && <Items name={name} revision={revision} />}
    </div>
  );
};
