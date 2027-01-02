import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { WriteProblem } from '@/RuleFeeds/components/WriteProblem';
import {
  CHOICE_WRITES,
  useChoice,
  useSaveChoice,
} from '@/RuleFeeds/hooks/choice';
import { useCanWriteGroups } from '@/RuleFeeds/hooks/groups';
import { nextChoice, type Overrule } from '@/RuleFeeds/utils/choice';
import { count, roundedLimit } from '@/RuleFeeds/utils/words';
import { useIsMutating } from '@tanstack/react-query';
import { App, Button, InputNumber, Spin } from 'antd';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

export interface OverruleTarget {
  feed: string;
  item: string;
  title: string;
  action: Overrule;
}

const HEADINGS: Record<Overrule['kind'], string> = {
  allow: 'Allow',
  stop: 'Stop',
  clear: 'Remove the override',
  off: 'Turn off everywhere',
  on: 'Turn on',
};

const UNDO = ' To undo it, open the rule from its group, then Remove override.';

const ORG_BOUND =
  'Your account is bound to an organisation, so it can read overrides and not change them.';

/** A link to the rule from any page, since its notice stays until closed. */
const UndoLink = ({
  feed,
  item,
  onFollow,
}: {
  feed: string;
  item: string;
  onFollow: () => void;
}) => {
  const tab = useSearchParams().get('tab');
  const params = new URLSearchParams({ ...(tab && { tab }), feed, item });

  return (
    <Link
      href={`/rule-feeds?${params}`}
      scroll={false}
      onClick={onFollow}
      className="dark:text-link"
    >
      Open the rule to undo this
    </Link>
  );
};

const explain = (action: Overrule, limit: number | null) => {
  switch (action.kind) {
    case 'allow':
      return `This rule may match up to ${
        limit === null ? 'the number you enter of' : count(limit)
      } events a day for ${action.org} on ${action.source}.${
        typeof action.matches === 'number'
          ? ''
          : ' The limit applies once the engine can count the matches.'
      }${UNDO}`;
    case 'stop':
      return `This rule will not run for ${action.org} on ${action.source} until the override is removed.${
        action.state === 'version_waiting'
          ? ' The version running now stops too.'
          : ''
      }${UNDO}`;
    case 'clear':
      return `The engine decides again for ${action.org} on ${action.source}.`;
    case 'off':
      return 'This rule will not run for any organisation or source until it is turned on again.';
    case 'on':
      return 'The engine may run this rule again wherever a group asks for it.';
  }
};

const Body = ({
  target: { feed, item, title, action },
  onClose,
}: {
  target: OverruleTarget;
  onClose: () => void;
}) => {
  const { notification } = App.useApp();
  const current = useChoice(feed, item);
  const save = useSaveChoice(feed, item);
  const canWrite = useCanWriteGroups();
  const [limit, setLimit] = useState<number | null>(
    action.kind === 'allow' && typeof action.matches === 'number'
      ? roundedLimit(action.matches)
      : null,
  );

  // The engine sends no ETag with a choice the caller may only read.
  const readOnly = Boolean(current.data?.choice) && !current.data?.etag;

  const confirm = () => {
    if (!current.data) return;
    const next = nextChoice(current.data.choice, action, limit ?? undefined);
    // Nothing is stored, so there is nothing to remove.
    if (!next && !current.data.choice) {
      onClose();
      return;
    }
    const scope =
      action.kind === 'off' || action.kind === 'on'
        ? {}
        : { source: action.source, org: action.org };
    save.mutate(
      { next, etag: current.data.etag, scope },
      {
        onSuccess: (response) => {
          if (response && awaitsReview(response)) {
            announceAwaitingReview(notification, reviewTitle(title), {
              detail: REVIEW_DETAIL.ruleChoice,
              review: response,
            });
          } else {
            const undoable = ['allow', 'stop', 'off'].includes(action.kind);
            const key = `rule-choice/${feed}/${item}`;
            // An earlier notice offers to undo what this write has replaced.
            notification.destroy(key);
            notification.success({
              title: `Saved ${title}`,
              // The rule drawer's close button and controls are along the top.
              placement: 'bottomRight',
              ...(undoable && {
                key,
                duration: false,
                description: (
                  <UndoLink
                    feed={feed}
                    item={item}
                    onFollow={() => notification.destroy(key)}
                  />
                ),
              }),
            });
          }
          onClose();
        },
      },
    );
  };

  return (
    <>
      {current.isLoading && <Spin size="small" />}
      {current.error && (
        <LoadError
          what="the overrides"
          error={current.error}
          onRetry={() => void current.refetch()}
        />
      )}
      {action.kind === 'allow' && (
        <label className="flex items-center gap-2">
          Matches a day
          <InputNumber
            min={0}
            precision={0}
            value={limit}
            onChange={setLimit}
            className="w-40"
          />
        </label>
      )}
      <p>{explain(action, limit)}</p>
      {readOnly && <p>{ORG_BOUND}</p>}
      <WriteProblem
        error={save.error}
        onReload={() => {
          save.reset();
          void current.refetch();
        }}
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button
          type="primary"
          danger={action.kind === 'off'}
          loading={save.isPending}
          disabled={
            !canWrite ||
            !current.data ||
            current.isFetching ||
            current.isError ||
            readOnly ||
            (action.kind === 'allow' && limit === null)
          }
          onClick={confirm}
        >
          {HEADINGS[action.kind]}
        </Button>
      </div>
    </>
  );
};

export const OverruleModal = ({
  target,
  onClose,
}: {
  target: OverruleTarget | null;
  onClose: () => void;
}) => {
  const saving = useIsMutating({ mutationKey: CHOICE_WRITES }) > 0;

  return (
    <Modal
      title={target ? `${HEADINGS[target.action.kind]}: ${target.title}` : ''}
      open={target !== null}
      onCancel={onClose}
      // Closed while a write is out, nothing would say how it went.
      closable={!saving}
      keyboard={!saving}
      mask={{ closable: !saving }}
      footer={null}
      destroyOnHidden
    >
      {target && <Body target={target} onClose={onClose} />}
    </Modal>
  );
};
