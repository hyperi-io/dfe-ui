import { NotificationCard } from '@/core/components/NotificationCard';

export const Unreachable = ({ files }: { files?: string[] }) =>
  files?.length ? (
    <NotificationCard
      type="warning"
      title="Some files can't be read, so this list may be short"
      description={files.join(', ')}
    />
  ) : null;
