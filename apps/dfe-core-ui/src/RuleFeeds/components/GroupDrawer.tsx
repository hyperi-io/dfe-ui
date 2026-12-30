import { Drawer } from '@/core/components/Drawer';
import { GroupForm } from '@/RuleFeeds/components/GroupForm';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { Reading } from '@/RuleFeeds/components/Reading';
import { useGroup } from '@/RuleFeeds/hooks/groups';
import { toValues, type GroupValues } from '@/RuleFeeds/utils/group';
import { useState } from 'react';

export const ORG_BOUND =
  'Your account is bound to an organisation, so it can read groups and not change them.';

const BLANK: GroupValues = {
  name: '',
  feed: '',
  mode: 'labels',
  labels: [],
  include: [],
  exclude: [],
  orgs: [],
};

const Edit = ({ name, onClose }: { name: string; onClose: () => void }) => {
  const current = useGroup(name);
  // A later read must not replace what the person is typing.
  const [opened, setOpened] = useState(current.data);
  if (!opened && current.data) setOpened(current.data);

  const failed = current.error && (
    <LoadError
      what={`the group ${name}`}
      error={current.error}
      onRetry={() => void current.refetch()}
    />
  );
  if (!opened) return failed || <Reading failure={current.failureReason} />;
  if (!opened.etag) return <p>{ORG_BOUND}</p>;

  return (
    <>
      {failed}
      <GroupForm
        key={opened.etag}
        initial={toValues(name, opened.data.group)}
        etag={opened.etag}
        changed={current.data?.etag !== opened.etag}
        onClose={onClose}
        onReload={() =>
          void current.refetch().then(({ data }) => data && setOpened(data))
        }
      />
    </>
  );
};

/** `target` is a group's name to edit it, empty for a new one, or null. */
export const GroupDrawer = ({
  target,
  onClose,
}: {
  target: string | null;
  onClose: () => void;
}) => (
  <Drawer
    title={target ? `Edit ${target}` : 'New group'}
    open={target !== null}
    onClose={onClose}
    preventClickaway={{ enabled: true, title: 'Unsaved changes' }}
  >
    {target === '' && (
      <GroupForm initial={BLANK} etag={null} onClose={onClose} />
    )}
    {target && <Edit key={target} name={target} onClose={onClose} />}
  </Drawer>
);
