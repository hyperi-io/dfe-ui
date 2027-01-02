import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Modal } from '@/core/components/Modal';
import { ORG_BOUND } from '@/RuleFeeds/components/GroupDrawer';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { WriteProblem } from '@/RuleFeeds/components/WriteProblem';
import {
  GROUP_WRITES,
  useCanWriteGroups,
  useDeleteGroup,
  useGroup,
} from '@/RuleFeeds/hooks/groups';
import { useIsMutating } from '@tanstack/react-query';
import { App, Button, Spin } from 'antd';

const Body = ({ name, onClose }: { name: string; onClose: () => void }) => {
  const { notification } = App.useApp();
  const current = useGroup(name);
  const remove = useDeleteGroup(name);
  const canWrite = useCanWriteGroups();
  const etag = current.data?.etag;

  const confirm = () => {
    if (!etag) return;
    remove.mutate(etag, {
      onSuccess: (response) => {
        if (response && awaitsReview(response)) {
          announceAwaitingReview(notification, reviewTitle(name), {
            detail: REVIEW_DETAIL.ruleGroupDelete,
            review: response,
          });
        } else {
          notification.success({ title: `Deleted ${name}` });
        }
        onClose();
      },
    });
  };

  return (
    <>
      <p>
        The rules this group asks for stop running for its organisations, unless
        another group asks for them.
      </p>
      {current.isLoading && <Spin size="small" />}
      {/* The delete itself re-reads the group, which is then gone. */}
      {current.error && !remove.isPending && !remove.isSuccess && (
        <LoadError
          what={`the group ${name}`}
          error={current.error}
          onRetry={() => void current.refetch()}
        />
      )}
      {current.data && !etag && <p>{ORG_BOUND}</p>}
      <WriteProblem
        error={remove.error}
        onReload={() => {
          remove.reset();
          void current.refetch();
        }}
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onClose} disabled={remove.isPending}>
          Cancel
        </Button>
        <Button
          type="primary"
          danger
          loading={remove.isPending}
          disabled={!canWrite || !etag || current.isFetching}
          onClick={confirm}
        >
          Delete
        </Button>
      </div>
    </>
  );
};

export const DeleteGroupModal = ({
  name,
  onClose,
}: {
  name: string | null;
  onClose: () => void;
}) => {
  const deleting = useIsMutating({ mutationKey: GROUP_WRITES }) > 0;

  return (
    <Modal
      title={name ? `Delete ${name}` : ''}
      open={name !== null}
      onCancel={onClose}
      // Closed while a write is out, nothing would say how it went.
      closable={!deleting}
      keyboard={!deleting}
      mask={{ closable: !deleting }}
      footer={null}
      destroyOnHidden
    >
      {name && <Body name={name} onClose={onClose} />}
    </Modal>
  );
};
