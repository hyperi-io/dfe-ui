import { NotificationCard } from '@/core/components/NotificationCard';
import { Button } from 'antd';

/** A read that failed while what it read before is still on screen. */
export const ReadErrorNotice = ({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: Error;
  onRetry: () => void;
}) => (
  <NotificationCard
    type="error"
    title={title}
    description={error.message}
    action={
      <Button size="small" onClick={onRetry}>
        Try again
      </Button>
    }
  />
);
