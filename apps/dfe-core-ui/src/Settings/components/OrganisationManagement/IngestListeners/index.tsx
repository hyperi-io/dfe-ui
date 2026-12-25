import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { SectionCard } from '@/core/components/SectionCard';
import { ApiError } from '@/core/config/api/client';
import { useFetchIngestListeners } from '@/Settings/hooks/ingestListeners';
import {
  TIngestListener,
  TIngestListenerName,
  TOpenedListener,
} from '@/Settings/hooks/ingestListeners/types';
import { IconAlertTriangle } from '@repo/dfe-icons';
import { Tag } from 'antd';
import { useRef, useState } from 'react';
import { OpenListener } from './OpenListener';

const LABELS: Record<TIngestListenerName, string> = {
  http: 'HTTP',
  grpc: 'gRPC',
  otlp: 'OTLP',
  splunk_hec: 'Splunk HEC',
  prometheus_rw: 'Prometheus remote write',
};

const credentials = (count: number) =>
  `${count} ingest ${count === 1 ? 'credential' : 'credentials'}`;

const CLOSE_AGAIN =
  'To close it again, add an ingest credential for this listener.';

/** What an opening left undone, which the list does not report. */
const NotApplied = ({ opened }: { opened: TOpenedListener }) => {
  const restarts = opened.restart_required ?? [];
  return (
    <>
      {opened.apps_sync_error && (
        <NotificationCard
          type="warning"
          icon={<IconAlertTriangle />}
          title="Opened, but the apps did not follow"
          description={
            <>
              <p className="m-0">{opened.apps_sync_error}</p>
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
          title="Opened. These apps need a restart to read it"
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
    </>
  );
};

const ListenerRow = ({
  listener,
  unreadable,
}: {
  listener: TIngestListener;
  unreadable: boolean;
}) => {
  const { name, token_required, credential_count } = listener;
  const row = useRef<HTMLLIElement>(null);
  const [opened, setOpened] = useState<TOpenedListener>();
  // No credential lists a closed one, so no sender's token gets in.
  const closed = (token_required || unreadable) && credential_count === 0;
  const open = !token_required && !unreadable;
  const canOpen = closed && !unreadable;
  const behind = open ? opened : undefined;
  const label = LABELS[name];

  let state = { text: 'Token required', color: 'green' };
  let why = 'A sender needs a token from a credential that lists it.';
  if (closed) {
    state = { text: 'Closed', color: 'orange' };
    why = unreadable
      ? 'Closed until the list can be read.'
      : 'No credential lists it, so every sender is rejected until it is opened.';
  } else if (open) {
    state = { text: 'Open', color: 'blue' };
    why = `Accepts senders that send no token. ${CLOSE_AGAIN}`;
    if (behind?.apps_sync_error) {
      state = { text: 'Open, apps not updated', color: 'orange' };
      why = `The receiver may still ask for a token. ${CLOSE_AGAIN}`;
    } else if (behind?.restart_required?.length) {
      state = { text: 'Open, restart needed', color: 'orange' };
      why = `Not in effect until the apps below restart. ${CLOSE_AGAIN}`;
    }
  }

  return (
    <li
      ref={row}
      tabIndex={-1}
      aria-label={`${label} listener`}
      className="flex flex-col gap-2 rounded-sm py-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-tertiary"
    >
      <div className="flex flex-col gap-2 @md:flex-row @md:items-center @md:justify-between @md:gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{label}</span>
            <Tag className="m-0" color={state.color}>
              {state.text}
            </Tag>
            <span className="text-sm">{credentials(credential_count)}</span>
          </span>
          <span className="text-sm text-foreground/70 dark:text-dark-foreground/70">
            {why}
          </span>
        </div>
        <div className="flex shrink-0 gap-2 @md:justify-end">
          <OpenListener
            listener={name}
            label={label}
            canOpen={canOpen}
            onOpened={setOpened}
            onDone={() => row.current?.focus()}
          />
        </div>
      </div>
      {behind && <NotApplied opened={behind} />}
    </li>
  );
};

/** The receiver's token listeners, for a system-wide reader of organisations. */
export const IngestListeners = () => {
  const { isAuthorized } = useRbac({
    action: RbacProtected.rbacActions.org_read,
  });
  const { data, error } = useFetchIngestListeners({
    queryEnabled: isAuthorized,
  });

  // The engine answers 403 to a session scoped to an organisation, which sees no listeners.
  const forbidden = error instanceof ApiError && error.status === 403;
  if (!isAuthorized || forbidden || (!data && !error)) return null;

  const listeners = data?.items ?? [];
  const unreadable = listeners.find((l) => l.closed_reason)?.closed_reason;

  return (
    <SectionCard
      title="Ingest listeners"
      description="The receiver inputs that can require a token. A closed listener has no credential and rejects senders."
    >
      {!data && error && (
        <GenericErrorCard
          title="Error fetching listeners"
          description={error.message}
        />
      )}
      {unreadable && (
        <GenericErrorCard
          title="The list of closed listeners can't be read"
          description={unreadable}
        />
      )}
      <ul className="@container flex flex-col divide-y divide-foreground/10 dark:divide-dark-foreground/10">
        {listeners.map((listener) => (
          <ListenerRow
            key={listener.name}
            listener={listener}
            unreadable={Boolean(unreadable)}
          />
        ))}
      </ul>
    </SectionCard>
  );
};
