import type { Waiting } from '@/RuleFeeds/hooks/saved';
import { Button } from 'antd';

interface Reload {
  isFetching: boolean;
  refetch: () => unknown;
}

export const SavedNote = ({
  mark,
  reads,
}: {
  mark: Waiting;
  /** The reads that have to show the write. */
  reads: Reload[];
}) => {
  let written = mark.deleted ? 'Deleted' : 'Saved';
  if (mark.held) written = 'Sent for review';

  return (
    <div
      role="status"
      className="flex max-w-34 flex-col items-start gap-1 whitespace-normal"
    >
      <p className="m-0">
        {written}
        {mark.unread
          ? ", but the list couldn't be read again"
          : ', waiting for the new list'}
      </p>
      {mark.unread && (
        <Button
          size="small"
          loading={reads.some(({ isFetching }) => isFetching)}
          onClick={() => reads.forEach((read) => void read.refetch())}
        >
          Try again
        </Button>
      )}
    </div>
  );
};
