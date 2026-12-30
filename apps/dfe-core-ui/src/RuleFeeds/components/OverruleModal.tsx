import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { WriteProblem } from '@/RuleFeeds/components/WriteProblem';
import { useChoice, useSaveChoice } from '@/RuleFeeds/hooks/choice';
import { nextChoice, type Overrule } from '@/RuleFeeds/utils/choice';
import { count, roundedLimit } from '@/RuleFeeds/utils/words';
import { App, Button, InputNumber, Spin } from 'antd';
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
  off: 'Turn off',
  on: 'Turn on',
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
      }`;
    case 'stop':
      return `This rule will not run for ${action.org} on ${action.source} until the override is removed.${
        action.state === 'version_waiting'
          ? ' The version running now stops too.'
          : ''
      } To undo it, open the rule from its group, then Remove override.`;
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
  const [limit, setLimit] = useState<number | null>(
    action.kind === 'allow' && typeof action.matches === 'number'
      ? roundedLimit(action.matches)
      : null,
  );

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
            notification.success({ title: `Saved ${title}` });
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
      <WriteProblem
        error={save.error}
        onReload={() => {
          save.reset();
          void current.refetch();
        }}
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          type="primary"
          danger={action.kind === 'off'}
          loading={save.isPending}
          disabled={
            !current.data ||
            current.isFetching ||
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
}) => (
  <Modal
    title={target ? `${HEADINGS[target.action.kind]}: ${target.title}` : ''}
    open={target !== null}
    onCancel={onClose}
    footer={null}
    destroyOnHidden
  >
    {target && <Body target={target} onClose={onClose} />}
  </Modal>
);
