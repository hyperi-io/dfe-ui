import { NotificationCard } from '@/core/components/NotificationCard';
import { components } from '@repo/dfe-engine-types';
import { IconAlertTriangle } from '@repo/dfe-icons';

/** What a write did to the running apps. */
export type TAppsWrite = Pick<
  components['schemas']['OrgUpdateResponse'],
  'apps_sync_error' | 'restart_required'
>;

export const isNotApplied = (write: TAppsWrite) =>
  Boolean(write.apps_sync_error || write.restart_required?.length);

/** What a saved write left undone in the running apps. */
export const NotApplied = ({
  done,
  write,
  restartTitle = `${done}. These apps need a restart to read it`,
}: {
  /** What did happen, as the title opens. */
  done: string;
  write: TAppsWrite;
  /** For commands from several writes, which no one `done` covers. */
  restartTitle?: string;
}) => {
  if (!isNotApplied(write)) return null;
  const restarts = write.restart_required ?? [];
  return (
    <div className="flex flex-col gap-2">
      {write.apps_sync_error && (
        <NotificationCard
          type="warning"
          icon={<IconAlertTriangle />}
          title={`${done}, but the apps did not follow`}
          description={
            <>
              <p className="m-0">{write.apps_sync_error}</p>
              <p className="m-0">
                The next organisation, source or ingest credential save retries
                it.
              </p>
            </>
          }
        />
      )}
      {restarts.length > 0 && (
        <NotificationCard
          type="warning"
          icon={<IconAlertTriangle />}
          title={restartTitle}
          description={
            <ul className="m-0 list-none p-0">
              {restarts.map((command) => (
                <li key={command} className="font-mono text-xs wrap-anywhere">
                  {command}
                </li>
              ))}
            </ul>
          }
        />
      )}
    </div>
  );
};
