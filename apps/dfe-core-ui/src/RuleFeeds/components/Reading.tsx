import { NotificationCard } from '@/core/components/NotificationCard';
import { isFeedsLoading } from '@/core/config/api/queryClient';
import { Spin } from 'antd';

/** A first read still in flight, `failure` being why the last ask of it failed. */
export const Reading = ({ failure }: { failure: Error | null }) => {
  if (!isFeedsLoading(failure)) return <Spin />;

  return (
    <NotificationCard
      type="info"
      title="The rules are still loading"
      description="The engine restarted and is working out the rules. This page asks again by itself."
      action={<Spin size="small" />}
    />
  );
};
