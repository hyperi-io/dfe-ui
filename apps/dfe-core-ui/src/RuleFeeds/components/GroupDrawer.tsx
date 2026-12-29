import { Drawer } from '@/core/components/Drawer';
import { GroupForm } from '@/RuleFeeds/components/GroupForm';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { useGroup } from '@/RuleFeeds/hooks/groups';
import { toValues, type GroupValues } from '@/RuleFeeds/utils/group';
import { Spin } from 'antd';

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

  if (current.error) {
    return <LoadError what={`the group ${name}`} error={current.error} />;
  }
  if (!current.data) return <Spin />;
  if (!current.data.etag) return <p>{ORG_BOUND}</p>;

  return (
    <GroupForm
      // A newer read starts the form again from what is stored.
      key={current.data.etag}
      initial={toValues(name, current.data.data.group)}
      etag={current.data.etag}
      onClose={onClose}
      onReload={() => void current.refetch()}
    />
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
  >
    {target === '' && (
      <GroupForm initial={BLANK} etag={null} onClose={onClose} />
    )}
    {target && <Edit name={target} onClose={onClose} />}
  </Drawer>
);
