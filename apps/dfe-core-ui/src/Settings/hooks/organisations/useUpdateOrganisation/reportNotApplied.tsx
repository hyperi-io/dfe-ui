import { dropNotice, keepNotice } from '@/core/components/AwaitingReview';
import {
  NotApplied,
  TAppsWrite,
} from '@/Settings/components/OrganisationManagement/NotApplied';
import type { NotificationInstance } from 'antd/es/notification/interface';

const KEY = 'organisation-not-applied';

/** What organisation saves have left undone in the running apps. */
interface Behind {
  /** The latest save the apps did not follow, until one they do. */
  failed?: { done: string; error: string };
  /** Restart commands, kept until a person closes the notice. */
  commands: string[];
  /** What the last save to name a command did, by organisation. */
  from: Map<string, string>;
}

// By the notification API, which lasts as long as the notices it has on screen.
const behind = new WeakMap<NotificationInstance, Behind>();

/** Puts what an organisation save left undone into the one notice that says so. */
export const reportNotApplied = (
  api: NotificationInstance,
  {
    org,
    label,
    done,
    reconciled,
    write,
  }: {
    org: string;
    /** The display name the notice calls it by. */
    label: string;
    done: string;
    /** Whether the save reconciled the apps. */
    reconciled: boolean;
    write: TAppsWrite;
  },
) => {
  const held = behind.get(api) ?? {
    commands: [],
    from: new Map<string, string>(),
  };
  const did = `Organisation ${label} ${done}`;
  // A reconcile covers every app, so one with no error leaves none behind.
  if (reconciled || write.apps_sync_error) {
    held.failed = write.apps_sync_error
      ? { done: did, error: write.apps_sync_error }
      : undefined;
  }
  // A save that changes no file names no command, run or not, so earlier ones stay.
  if (write.restart_required?.length) {
    held.commands = [...new Set([...held.commands, ...write.restart_required])];
    held.from.set(org, did);
  }

  if (!held.failed && held.commands.length === 0) {
    behind.delete(api);
    dropNotice(KEY);
    return;
  }
  behind.set(api, held);

  const [first = did, ...others] = held.from.values();
  keepNotice({
    api,
    key: KEY,
    notice: {
      description: (
        <div className="flex flex-col gap-2">
          {held.failed && (
            <NotApplied
              done={held.failed.done}
              write={{ apps_sync_error: held.failed.error }}
            />
          )}
          <NotApplied
            done={first}
            write={{ restart_required: held.commands }}
            restartTitle={
              others.length
                ? 'These apps need a restart to read the organisation changes'
                : undefined
            }
          />
        </div>
      ),
      placement: 'bottomRight',
      duration: 0,
    },
    onClose: () => behind.delete(api),
  });
};
