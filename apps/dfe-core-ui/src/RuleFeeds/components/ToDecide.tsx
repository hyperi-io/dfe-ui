import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import { ItemLink } from '@/RuleFeeds/components/ItemLink';
import { NarrowOnly } from '@/RuleFeeds/components/NarrowOnly';
import {
  OverruleModal,
  type OverruleTarget,
} from '@/RuleFeeds/components/OverruleModal';
import { SavedNote } from '@/RuleFeeds/components/SavedNote';
import { markFor, useSavedSince } from '@/RuleFeeds/hooks/saved';
import type { Overrule } from '@/RuleFeeds/utils/choice';
import {
  decisionReason,
  severity,
  type Decision,
} from '@/RuleFeeds/utils/words';
import { FIT_TABLE } from '@/RuleFeeds/utils/table';
import { IconBan, IconCircleCheck, IconPower } from '@repo/dfe-icons';
import { Button } from 'antd';
import { useState, type ComponentProps } from 'react';

export const ToDecide = ({
  decisions,
  read,
}: {
  decisions: Decision[];
  /** The query behind the list. */
  read: Parameters<typeof useSavedSince>[number] &
    ComponentProps<typeof SavedNote>['reads'][number];
}) => {
  const saved = useSavedSince(read);
  const [target, setTarget] = useState<OverruleTarget | null>(null);
  const administered = useAdministeredOrg();
  // The engine takes a choice from a platform account alone.
  const canWrite =
    RbacProtected.useRbac({
      action: RbacProtected.rbacActions.rule_groups_write,
    }).isAuthorized && !administered;

  const ask = (row: Decision, action: Overrule) =>
    setTarget({
      feed: row.feed,
      item: row.item,
      title: row.title || row.item,
      action,
    });

  return (
    <>
      {decisions.length === 0 ? (
        <NotificationCard
          type="info"
          title="Nothing to decide"
          description="Rules that are too noisy, couldn't be measured or have a noisier new version show here. Nothing needs you until one does."
        />
      ) : (
        <Table<Decision>
          {...FIT_TABLE}
          dataSource={decisions}
          rowKey={(row) =>
            [row.feed, row.item, row.source, row.org, row.state].join('|')
          }
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            {
              title: 'Rule',
              render: (_, row) => (
                <>
                  <ItemLink feed={row.feed} item={row.item} title={row.title} />
                  <NarrowOnly>{severity(row.level)}</NarrowOnly>
                </>
              ),
            },
            {
              title: 'Severity',
              responsive: ['lg'],
              render: (_, row) => severity(row.level),
            },
            {
              title: 'Organisation',
              render: (_, row) => (
                <>
                  {row.org}
                  {row.source && <NarrowOnly>on {row.source}</NarrowOnly>}
                </>
              ),
            },
            { title: 'Source', dataIndex: 'source', responsive: ['lg'] },
            {
              title: 'Why',
              render: (_, row) => (
                <div className="max-w-80 min-w-40 whitespace-normal">
                  {decisionReason(row)}
                </div>
              ),
            },
            {
              title: 'Decide',
              fixed: 'end',
              render: (_, row) => {
                const { source, org } = row;
                const name = row.title || row.item;
                const mark = markFor(saved, row);
                const off = !canWrite || Boolean(mark);
                return (
                  <div className="flex flex-col gap-1">
                    {mark && <SavedNote mark={mark} reads={[read]} />}
                    <div className="flex gap-2">
                      {source && org && row.state !== 'name_taken' && (
                        <>
                          <Tooltip title={`Allow for ${org} on ${source}`}>
                            <Button
                              size="small"
                              shape="circle"
                              type="primary"
                              icon={<IconCircleCheck />}
                              disabled={off}
                              aria-label={`Allow ${name} for ${org}`}
                              onClick={() =>
                                ask(row, {
                                  kind: 'allow',
                                  source,
                                  org,
                                  matches: row.matches,
                                })
                              }
                            />
                          </Tooltip>
                          <Tooltip title={`Stop for ${org} on ${source}`}>
                            <Button
                              size="small"
                              shape="circle"
                              icon={<IconBan />}
                              disabled={off}
                              aria-label={`Stop ${name} for ${org}`}
                              onClick={() =>
                                ask(row, {
                                  kind: 'stop',
                                  source,
                                  org,
                                  state: row.state,
                                })
                              }
                            />
                          </Tooltip>
                        </>
                      )}
                      <Tooltip title="Turn off for every organisation">
                        <Button
                          size="small"
                          shape="circle"
                          danger
                          icon={<IconPower />}
                          disabled={off}
                          aria-label={`Turn off ${name}`}
                          onClick={() => ask(row, { kind: 'off' })}
                        />
                      </Tooltip>
                    </div>
                  </div>
                );
              },
            },
          ]}
        />
      )}
      {/* Kept mounted while the list empties, so a save can finish closing it. */}
      <OverruleModal target={target} onClose={() => setTarget(null)} />
    </>
  );
};
