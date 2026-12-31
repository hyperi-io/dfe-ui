import { NotificationCard } from '@/core/components/NotificationCard';
import {
  ApiError,
  ApiTimeoutError,
  getApiErrorResponseBody,
} from '@/core/config/api/client';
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
  const canPass =
    !(error instanceof ApiError) ||
    (error.status >= 500 &&
      getApiErrorResponseBody(error)?.code !== 'not_configured');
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
        canPass && (
          <Button size="small" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
};
