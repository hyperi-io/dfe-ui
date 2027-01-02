import { toPagerTotal } from '@/core/config/api/pagination';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import { DeleteGroupModal } from '@/RuleFeeds/components/DeleteGroupModal';
import { FromPack } from '@/RuleFeeds/components/FromPack';
import { GroupDrawer } from '@/RuleFeeds/components/GroupDrawer';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { NarrowOnly } from '@/RuleFeeds/components/NarrowOnly';
import { PreviewItems } from '@/RuleFeeds/components/PreviewItems';
import { Reading } from '@/RuleFeeds/components/Reading';
import { SavedNote } from '@/RuleFeeds/components/SavedNote';
import { TextLink } from '@/RuleFeeds/components/TextLink';
import { Unreachable } from '@/RuleFeeds/components/Unreachable';
import { useFeeds } from '@/RuleFeeds/hooks/feeds';
import {
  GROUP_PAGE,
  useCanWriteGroups,
  useGroupItems,
  useGroups,
} from '@/RuleFeeds/hooks/groups';
import { useSavedSince } from '@/RuleFeeds/hooks/saved';
import { useRuleFeedsUrl } from '@/RuleFeeds/hooks/url';
import { picks, type RuleGroup } from '@/RuleFeeds/utils/group';
import { FIT_TABLE } from '@/RuleFeeds/utils/table';
import { count } from '@/RuleFeeds/utils/words';
import type { components } from '@repo/dfe-engine-types';
import { IconPencil, IconTrash } from '@repo/dfe-icons';
import { Button, Spin } from 'antd';
import { useState } from 'react';

type Row = components['schemas']['RuleGroupResponse'];

const COUNTS = [
  ['items', 'Rules', 'Rules this group asks for'],
  ['running', 'Running', 'Run for at least one of its organisations'],
  ['held', 'Held for all', 'Tried, but none of its organisations runs them'],
  ['idle', 'Idle', 'Turned off, not tried yet or taken by no source'],
] as const;

const Rules = ({ name, group }: { name: string; group: RuleGroup }) => {
  const found = useGroupItems(name, group);

  const failed = found.error && (
    <LoadError
      what={`the rules of ${name}`}
      error={found.error}
      onRetry={() => void found.refetch()}
    />
  );
  if (!found.data) return failed || <Spin />;
  return (
    <div className="flex flex-col gap-2">
      {failed}
      <PreviewItems feed={group.feed} preview={found.data} />
    </div>
  );
};

export const Groups = () => {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const groups = useGroups(page);
  const { setTab } = useRuleFeedsUrl();
  const administered = useAdministeredOrg();
  const canWrite = useCanWriteGroups();
  const canReadFeeds = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.feeds_read,
  }).isAuthorized;
  const feeds = useFeeds(1, { enabled: canReadFeeds });
  const noFeed =
    feeds.data?.items.length === 0 && !feeds.data.unreachable?.length;
  let firstStep =
    'Rules run once an administrator or analyst creates a group for your organisation.';
  if (canWrite) {
    firstStep = noFeed
      ? 'Add a feed first, with a pack or through the API or the dfe command line. Then create a group to say which of its rules run.'
      : 'Create a group to say which rules of a feed run, and for which organisations.';
  }
  const saved = useSavedSince(groups);
  const savedMark = (name: string) =>
    saved.findLast(({ group }) => group === name);

  const failed = groups.error && (
    <LoadError
      what="the rule groups"
      error={groups.error}
      onRetry={() => void groups.refetch()}
    />
  );
  if (!groups.data) {
    return failed || <Reading failure={groups.failureReason} />;
  }
  const { items, unreachable } = groups.data;
  // Removing the last entry of a later page would leave nothing to page from.
  if (items.length === 0 && page > 1) setPage(page - 1);

  return (
    <div className="flex flex-col gap-2">
      {failed}
      <Unreachable files={unreachable} />
      {items.length === 0 && page === 1 ? (
        !unreachable?.length && (
          <NotificationCard
            type="info"
            title={canWrite && noFeed ? 'No feed yet' : 'No group yet'}
            description={firstStep}
          />
        )
      ) : (
        <Table<Row>
          {...FIT_TABLE}
          dataSource={items}
          rowKey="name"
          pagination={{
            current: page,
            pageSize: GROUP_PAGE,
            total: toPagerTotal(groups.data, page, GROUP_PAGE),
            showSizeChanger: false,
            hideOnSinglePage: true,
            onChange: setPage,
          }}
          expandable={
            administered
              ? undefined
              : {
                  expandedRowRender: (row) => (
                    <Rules name={row.name} group={row.group} />
                  ),
                }
          }
          columns={[
            {
              title: 'Name',
              render: (_, row) => {
                const mark = savedMark(row.name);
                return (
                  <div className="min-w-32 whitespace-normal">
                    {row.name}
                    {row.pack && <FromPack pack={row.pack} />}
                    {mark && <SavedNote mark={mark} reads={[groups]} />}
                    {row.counts?.to_decide === null && (
                      <div>To decide: working it out</div>
                    )}
                    {!!row.counts?.to_decide && (
                      <div>
                        <TextLink onClick={() => setTab('decide')}>
                          {count(row.counts.to_decide)} to decide
                        </TextLink>
                      </div>
                    )}
                    <NarrowOnly>{row.group.feed}</NarrowOnly>
                  </div>
                );
              },
            },
            {
              title: 'Feed',
              responsive: ['lg'],
              render: (_, row) => row.group.feed,
            },
            {
              title: 'Picks',
              render: (_, row) => (
                <div className="max-w-80 whitespace-normal">
                  {picks(row.group)}
                  {row.group.orgs && (
                    <NarrowOnly>for {row.group.orgs.join(', ')}</NarrowOnly>
                  )}
                </div>
              ),
            },
            {
              title: 'Organisations',
              responsive: ['lg'],
              render: (_, row) => row.group.orgs?.join(', '),
            },
            ...COUNTS.map(([key, title, meaning]) => ({
              title: (
                <Tooltip title={meaning}>
                  <span>{title}</span>
                </Tooltip>
              ),
              key,
              align: 'right' as const,
              render: (_: unknown, row: Row) =>
                row.counts ? count(row.counts[key]) : '',
            })),
            {
              title: 'Actions',
              fixed: 'end',
              render: (_, row) => (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="small"
                    shape="circle"
                    aria-label={`Edit ${row.name}`}
                    icon={<IconPencil />}
                    disabled={!canWrite || Boolean(savedMark(row.name))}
                    onClick={() => setEditing(row.name)}
                  />
                  <Button
                    size="small"
                    shape="circle"
                    danger
                    aria-label={`Delete ${row.name}`}
                    icon={<IconTrash />}
                    disabled={!canWrite || Boolean(savedMark(row.name))}
                    onClick={() => setDeleting(row.name)}
                  />
                </div>
              ),
            },
          ]}
        />
      )}
      <GroupDrawer target={editing} onClose={() => setEditing(null)} />
      <DeleteGroupModal name={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
};
