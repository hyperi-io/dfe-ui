import type { components } from '@repo/dfe-engine-types';
import type { NotificationInstance } from 'antd/es/notification/interface';

type TSourceWrite = Pick<
  components['schemas']['SourceResponse'],
  'apps_sync_error' | 'restart_required'
> &
  Pick<components['schemas']['SchemaDeployResult'], 'views_skipped'>;

/** Warns what a stored source write or deploy left unapplied. It stays until closed, clear of the sidebar's buttons. */
export const announceNotApplied = (
  api: NotificationInstance,
  write: TSourceWrite,
) => {
  if (write.apps_sync_error) {
    api.warning({
      title: 'The apps did not follow this source',
      description: write.apps_sync_error,
      placement: 'bottomRight',
      duration: 0,
    });
  }
  if (write.views_skipped?.length) {
    api.warning({
      title: 'Some views were not created',
      description: `A table already holds the view name for: ${write.views_skipped.join(', ')}`,
      placement: 'bottomRight',
      duration: 0,
    });
  }
  if (write.restart_required?.length) {
    api.warning({
      title: 'These apps need a restart to apply this change',
      description: (
        <ul className="m-0 list-none p-0">
          {write.restart_required.map((command) => (
            <li key={command} className="font-mono text-xs wrap-anywhere">
              {command}
            </li>
          ))}
        </ul>
      ),
      placement: 'bottomRight',
      duration: 0,
    });
  }
};
