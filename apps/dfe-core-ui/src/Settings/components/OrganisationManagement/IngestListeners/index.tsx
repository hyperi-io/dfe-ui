import { GenericErrorCard } from '@/core/components/GenericError';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { SectionCard } from '@/core/components/SectionCard';
import { ApiError } from '@/core/config/api/client';
import { useFetchIngestListeners } from '@/Settings/hooks/ingestListeners';
import {
  TChangedListener,
  TIngestListener,
  TIngestListenerName,
  TListenerChange,
} from '@/Settings/hooks/ingestListeners/types';
import { Tag } from 'antd';
import { useRef, useState } from 'react';
import {
  isNotApplied,
  NotApplied,
} from '@/Settings/components/OrganisationManagement/NotApplied';
import { ChangeListener } from './ChangeListener';

const LABELS: Record<TIngestListenerName, string> = {
  http: 'HTTP',
  grpc: 'gRPC',
  otlp: 'OTLP',
  splunk_hec: 'Splunk HEC',
  prometheus_rw: 'Prometheus remote write',
};

const credentials = (count: number) =>
  `${count} ingest ${count === 1 ? 'credential' : 'credentials'}`;

const ListenerRow = ({
  listener,
  unreadable,
}: {
  listener: TIngestListener;
  unreadable: boolean;
}) => {
  const { name, token_required, credential_count } = listener;
  const row = useRef<HTMLLIElement>(null);
  const [written, setWritten] = useState<{
    change: TListenerChange;
    result: TChangedListener;
  }>();
  // No credential lists a closed one, so no sender's token gets in.
  const closed = (token_required || unreadable) && credential_count === 0;
  const open = !token_required && !unreadable;
  const canOpen = closed && !unreadable;
  // What this session's write left behind, while the list still agrees with it.
  const behind =
    written && written.change === (open ? 'open' : 'close')
      ? written.result
      : undefined;
  // The list keeps a restart the receiver has not taken across a reload.
  const restarts = [
    ...new Set([
      ...(listener.restart_required ?? []),
      ...(behind?.restart_required ?? []),
    ]),
  ];
  const label = LABELS[name];

  let state = { text: 'Token required', color: 'green' };
  let why = 'A sender needs a token from a credential that lists it.';
  if (closed) {
    state = { text: 'Closed', color: 'orange' };
    why = unreadable
      ? 'Closed until the list can be read.'
      : 'No credential lists it, so every sender is rejected until it is opened or a credential is added.';
  } else if (open) {
    state = { text: 'Open', color: 'blue' };
    why =
      'Accepts senders that send no token. Close it before an organisation adds an ingest credential for it.';
  }
  // What the receiver may still do while it runs the old setting.
  const stale = open
    ? 'The receiver may still ask for a token'
    : 'The receiver may still accept senders without a token';
  if (behind?.apps_sync_error) {
    state = { text: `${state.text}, apps not updated`, color: 'orange' };
    why = `${stale}.`;
  } else if (restarts.length) {
    state = { text: `${state.text}, restart needed`, color: 'orange' };
    why = `${stale} until it restarts.`;
  }
  const unapplied = {
    apps_sync_error: behind?.apps_sync_error ?? null,
    restart_required: restarts,
  };
  const changes: [TListenerChange, boolean][] = [
    ['open', canOpen],
    ['close', open],
  ];

  return (
    <li
      ref={row}
      tabIndex={-1}
      aria-label={`${label} listener`}
      className="grid gap-2 rounded-sm py-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-tertiary @md:grid-cols-[minmax(0,1fr)_auto] @md:items-center @md:gap-x-4"
    >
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
      {isNotApplied(unapplied) && (
        <div className="@md:col-span-2">
          <NotApplied done={open ? 'Opened' : 'Closed'} write={unapplied} />
        </div>
      )}
      {/* After the notice in a narrow card, so the command is read before the button that undoes the change. */}
      <div className="flex gap-2 empty:hidden @md:col-start-2 @md:row-start-1 @md:justify-end">
        {changes.map(([change, offered]) => (
          <ChangeListener
            key={change}
            change={change}
            listener={name}
            label={label}
            offered={offered}
            onChanged={(result) => setWritten({ change, result })}
            onDone={() => row.current?.focus()}
          />
        ))}
      </div>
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
      description="The receiver inputs that can require a token, shared by every organisation. A closed listener has no credential and rejects senders."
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
