import { NotificationCard } from '@/core/components/NotificationCard';
import { ApiError, ApiTimeoutError } from '@/core/config/api/client';
import { isFeedsLoading } from '@/core/config/api/queryClient';
import { Button } from 'antd';

export const LoadError = ({
  what,
  error,
  onRetry,
}: {
  what: string;
  error: Error;
  onRetry: () => void;
}) => {
  const slow = error instanceof ApiTimeoutError;
  let title = `Could not read ${what}`;
  if (slow) title = `Reading ${what} took too long`;
  if (error instanceof ApiError && error.status === 403) {
    title = `Your role does not allow reading ${what}`;
  }

  return (
    <NotificationCard
      type="error"
      title={title}
      description={error.message}
      action={
        (slow || isFeedsLoading(error)) && (
          <Button size="small" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
};
