import { NotificationCard } from '@/core/components/NotificationCard';
import { ApiError } from '@/core/config/api/client';

export const LoadError = ({ what, error }: { what: string; error: Error }) => (
  <NotificationCard
    type="error"
    title={
      error instanceof ApiError && error.status === 403
        ? `Your role does not allow reading ${what}`
        : `Could not read ${what}`
    }
    description={error.message}
  />
);
