import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Table } from '@/core/components/Table';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import {
  OverruleModal,
  type OverruleTarget,
} from '@/RuleFeeds/components/OverruleModal';
import { SavedNote } from '@/RuleFeeds/components/SavedNote';
import { useChoice } from '@/RuleFeeds/hooks/choice';
import { useDecisions } from '@/RuleFeeds/hooks/decisions';
import { useItem } from '@/RuleFeeds/hooks/item';
import { markFor, useSavedSince } from '@/RuleFeeds/hooks/saved';
import type { ItemRef } from '@/RuleFeeds/hooks/url';
import type { Overrule } from '@/RuleFeeds/utils/choice';
import { otherReasons, runRows, type RunRow } from '@/RuleFeeds/utils/runs';
import { FIT_TABLE } from '@/RuleFeeds/utils/table';
import {
  count,
  decisionReason,
  isWebLink,
  severity,
} from '@/RuleFeeds/utils/words';
import { Button, Descriptions, Spin, Tag } from 'antd';
import { useState } from 'react';

const overrideWords = ({ override }: RunRow) => {
  if (override?.stop) return 'Stopped';
  if (typeof override?.limit === 'number') {
    return `Up to ${count(override.limit)} matches a day`;
  }
  return '';
};

const scope = ({ org, source }: { org?: string; source?: string }) => {
  const named = [
    org && `organisation ${org}`,
    source && `source ${source}`,
  ].filter(Boolean);
  return named.length > 0 ? ` (${named.join(', ')})` : '';
};

const Body = ({
  feed,
  item,
  ask,
}: ItemRef & { ask: (target: OverruleTarget) => void }) => {
  const detail = useItem({ feed, item });
  const choice = useChoice(feed, item);
  const decisions = useDecisions();
  const administered = useAdministeredOrg();
  // The engine takes a choice from a platform account alone.
  const canWrite =
    RbacProtected.useRbac({
      action: RbacProtected.rbacActions.rule_groups_write,
    }).isAuthorized && !administered;
  const reads = [detail, choice, decisions];
  const saved = useSavedSince(...reads);
  const allMark = markFor(saved, { feed, item });

  const failed = detail.error && (
    <LoadError
      what={`the rule ${item}`}
      error={detail.error}
      onRetry={() => void detail.refetch()}
    />
  );
  if (!detail.data) return failed || <Spin />;
  const rule = detail.data;
  const name = rule.title || item;
  const mine = (decisions.data ?? []).filter(
    (decision) => decision.feed === feed && decision.item === item,
  );
  const reasons = otherReasons(mine);
  // The engine lists a turned off rule's runs until it next reconciles.
  const runs = rule.off ? [] : rule.runs;
  const rows = runRows(
    runs,
    choice.data?.choice ?? null,
    mine,
    rule.off ? 'Turned off' : undefined,
  );
  let nowhere =
    'No trial result yet: either it has not been tried or no source takes it.';
  if (reasons.length > 0) nowhere = 'It runs nowhere yet.';
  if (rule.off) nowhere = 'It is turned off for every organisation.';
  const act = (action: Overrule) => ask({ feed, item, title: name, action });

  return (
    <div className="flex flex-col gap-3">
      {failed}
      <div className="flex items-center justify-end gap-2">
        {allMark && <SavedNote mark={allMark} reads={reads} />}
        <Button
          danger={!rule.off}
          disabled={!canWrite || Boolean(allMark)}
          onClick={() => act({ kind: rule.off ? 'on' : 'off' })}
        >
          {rule.off ? 'Turn on rule' : 'Turn off everywhere'}
        </Button>
      </div>
      {rule.off && (
        <p className="m-0">This rule is turned off, so it runs nowhere.</p>
      )}
      {rule.edited && (
        <p className="m-0">
          A person&apos;s own text runs in place of the feed&apos;s.
        </p>
      )}
      {rule.dropped && (
        <p className="m-0">
          The feed no longer has this rule. It stays because of an edit.
        </p>
      )}
      <Descriptions
        column={1}
        size="small"
        items={[
          { key: 'id', label: 'Id', children: item },
          {
            key: 'level',
            label: 'Severity',
            children: severity(rule.level),
          },
          { key: 'author', label: 'Author', children: rule.author },
          {
            key: 'link',
            label: 'Source page',
            children: isWebLink(rule.link) ? (
              <a
                href={rule.link}
                target="_blank"
                rel="noopener noreferrer"
                className="dark:text-link"
              >
                {rule.link}
              </a>
            ) : (
              rule.link
            ),
          },
          { key: 'feed', label: 'Feed', children: feed },
          {
            key: 'groups',
            label: 'Groups',
            children: rule.groups.join(', ') || 'No group asks for it',
          },
          {
            key: 'labels',
            label: 'Labels',
            children: (
              <div className="flex flex-wrap gap-1">
                {Object.entries(rule.labels).map(([label, value]) => (
                  <Tag key={label}>{`${label}: ${value}`}</Tag>
                ))}
              </div>
            ),
          },
          {
            key: 'tags',
            label: 'Tags',
            children: (
              <div className="flex flex-wrap gap-1">
                {rule.tags.map((tag) => (
                  <Tag key={tag}>{tag}</Tag>
                ))}
              </div>
            ),
          },
        ].filter(({ children }) => Boolean(children))}
      />
      {decisions.error && (
        <LoadError
          what="what waits on this rule"
          error={decisions.error}
          onRetry={() => void decisions.refetch()}
        />
      )}
      {choice.error && (
        <LoadError
          what="the overrides"
          error={choice.error}
          onRetry={() => void choice.refetch()}
        />
      )}
      <h3 className="m-0 text-sm font-medium">Where it runs</h3>
      {reasons.map((reason) => (
        <p
          key={[reason.state, reason.source, reason.org].join('|')}
          className="m-0"
        >
          {decisionReason(reason)}
          {scope(reason)}
        </p>
      ))}
      {/* A row can't show or undo an override that was not read, and the error above says so. */}
      {decisions.isLoading || choice.isLoading ? (
        <Spin size="small" />
      ) : !choice.data ? null : rows.length === 0 ? (
        <p className="m-0">{nowhere}</p>
      ) : (
        <Table<RunRow>
          {...FIT_TABLE}
          dataSource={rows}
          rowKey={(row) => `${row.source}|${row.org}`}
          columns={[
            { title: 'Organisation', dataIndex: 'org' },
            { title: 'Source', dataIndex: 'source' },
            {
              title: 'State',
              render: (_, row) => (
                <div className="max-w-48 whitespace-normal">
                  {row.words.map((words) => (
                    <p key={words} className="m-0">
                      {words}
                    </p>
                  ))}
                </div>
              ),
            },
            { title: 'Override', render: (_, row) => overrideWords(row) },
            {
              title: 'Decide',
              fixed: 'end',
              render: (_, row) => {
                const { source, org, allow, state, override } = row;
                const where = `${org} on ${source}`;
                const mark = markFor(saved, { feed, item, source, org });
                const off = !canWrite || Boolean(mark);
                return (
                  <div className="flex flex-col gap-1">
                    {mark && !allMark && (
                      <SavedNote mark={mark} reads={reads} />
                    )}
                    <div className="flex gap-2">
                      {allow && (
                        <Button
                          size="small"
                          type="primary"
                          disabled={off}
                          aria-label={`Allow for ${where}`}
                          onClick={() =>
                            act({ kind: 'allow', source, org, ...allow })
                          }
                        >
                          Allow
                        </Button>
                      )}
                      {!override?.stop && state !== 'stopped' && (
                        <Button
                          size="small"
                          disabled={off}
                          aria-label={`Stop for ${where}`}
                          onClick={() =>
                            act({ kind: 'stop', source, org, state })
                          }
                        >
                          Stop
                        </Button>
                      )}
                      {override && (
                        <Button
                          size="small"
                          disabled={off}
                          aria-label={`Remove the override for ${where}`}
                          onClick={() => act({ kind: 'clear', source, org })}
                        >
                          Remove override
                        </Button>
                      )}
                    </div>
                  </div>
                );
              },
            },
          ]}
        />
      )}
      <h3 className="m-0 text-sm font-medium">Rule text</h3>
      {rule.path && <p className="m-0">{rule.path}</p>}
      <CopyCodeBlock code={rule.body} />
    </div>
  );
};

export const ItemDrawer = ({
  open,
  onClose,
}: {
  open: ItemRef | null;
  onClose: () => void;
}) => {
  const [target, setTarget] = useState<OverruleTarget | null>(null);
  const detail = useItem(open);

  return (
    <>
      <Drawer
        title={detail.data ? detail.data.title || open?.item : 'Rule'}
        open={open !== null}
        onClose={onClose}
        size="max(55%, 48rem)"
      >
        {open && <Body {...open} ask={setTarget} />}
      </Drawer>
      {/* Outside the drawer, so typing a limit doesn't count as an unsaved edit of it. */}
      <OverruleModal target={target} onClose={() => setTarget(null)} />
    </>
  );
};
