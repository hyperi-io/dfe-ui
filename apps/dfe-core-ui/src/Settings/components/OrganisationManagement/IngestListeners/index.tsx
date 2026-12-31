import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { SectionCard } from '@/core/components/SectionCard';
import { ApiError } from '@/core/config/api/client';
import {
  useFetchIngestListeners,
  useRefreshIngestListeners,
} from '@/Settings/hooks/ingestListeners';
import {
  TChangedListener,
  TIngestListener,
  TIngestListenerName,
  TListenerChange,
  TListenerCredential,
} from '@/Settings/hooks/ingestListeners/types';
import { IconAlertTriangle } from '@repo/dfe-icons';
import { Button, Tag } from 'antd';
import { useRef, useState } from 'react';
import { ChangeListener, CHANGES } from './ChangeListener';
import { RestartCommand } from './words';

const LABELS: Record<TIngestListenerName, string> = {
  http: 'HTTP',
  grpc: 'gRPC',
  otlp: 'OTLP',
  splunk_hec: 'Splunk HEC',
  prometheus_rw: 'Prometheus remote write',
};

// A gRPC port started open has no auth to reload, so it stays open until the restart.
const CLOSING: Partial<Record<TIngestListenerName, string>> = {
  grpc: "Open. Closes at the receiver's next restart.",
  otlp: "Open over gRPC. Closes at the receiver's next restart.",
};

const credentials = (count: number) =>
  `${count} ingest ${count === 1 ? 'credential' : 'credentials'}`;

/** What stands between a listener its credentials cover and opening it. */
const howToOpen = (
  label: string,
  holders: TListenerCredential[],
  count: number,
) => {
  // The engine names only the credentials of organisations the caller reads.
  if (holders.length < count) {
    return "To open it, every credential has to stop covering it, including those of organisations you can't see.";
  }
  const one = holders.length === 1;
  const sole = holders.filter((held) => held.listeners.length === 1).length;
  if (sole === holders.length) {
    return one
      ? 'To open it, first delete its credential, which covers nothing else.'
      : `To open it, first delete its ${holders.length} credentials, which cover nothing else.`;
  }
  const remove = `To open it, first remove ${label} from its ${one ? 'credential' : `${holders.length} credentials`}.`;
  return sole
    ? `${remove} A credential that covers nothing else has to be deleted.`
    : remove;
};

const ListenerRow = ({
  listener,
  unreadable,
  stale,
}: {
  listener: TIngestListener;
  unreadable: boolean;
  stale: boolean;
}) => {
  const { name, token_required, credential_count } = listener;
  const holders = listener.credentials ?? [];
  const row = useRef<HTMLLIElement>(null);
  const refresh = useRefreshIngestListeners();
  // The list says whether the receiver is in step, and only a write says why not.
  const [reason, setReason] = useState<string | null>();
  const noteReason = (result: TChangedListener) =>
    setReason(result.apps_sync_error);
  // No credential covers a closed one, so no sender's token gets in.
  const closed = (token_required || unreadable) && credential_count === 0;
  const open = !token_required && !unreadable;
  const change: TListenerChange = open ? 'open' : 'close';
  const restarts = listener.restart_required ?? [];
  const unapplied = !unreadable && listener.receiver_in_step === false;
  const pending = unapplied || restarts.length > 0;
  const label = LABELS[name];
  const { verb, done } = CHANGES[change];
  const opening =
    credential_count > 0
      ? ` ${howToOpen(label, holders, credential_count)}`
      : '';

  let state = { text: 'Token required', color: 'green' };
  let why = `A sender needs a token from a credential for this listener.${opening}`;
  if (unreadable && credential_count === 0) {
    state = { text: 'Unknown', color: 'default' };
    why = "Not known while the list can't be read.";
  } else if (closed) {
    state = { text: 'Closed', color: 'orange' };
    why =
      'No credential covers it, so every sender is rejected until it is opened or a credential is added.';
    if (name === 'http') why += " DFE's own synthetic data still gets in.";
  } else if (open) {
    state = { text: 'Open', color: 'blue' };
    why =
      'Anyone who can reach it can send. Close it, or add an ingest credential for it, and every sender without a token is rejected.';
  }
  // The engine can't say what the receiver does where the change is not confirmed.
  if (unapplied) {
    state = { text: `${verb} not confirmed`, color: 'orange' };
    const now = open ? 'closed' : 'open';
    why = `May still be ${now}. The engine can't confirm the receiver has this.${opening}`;
  } else if (restarts.length > 0) {
    state = { text: `${verb}s at restart`, color: 'orange' };
    const now = open
      ? "May already be open. Opens by the receiver's next restart."
      : (CLOSING[name] ??
        "May still be open. Closes by the receiver's next restart.");
    why = `${now}${opening}`;
  }
  const actions = {
    listener,
    label,
    onDone: () => row.current?.focus(),
    onChanged: noteReason,
    stale,
  };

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
      <div className="flex gap-2 empty:hidden @md:col-start-2 @md:row-start-1 @md:justify-end">
        <ChangeListener
          {...actions}
          change="open"
          keep={pending}
          offered={closed && !unreadable}
        />
        <ChangeListener
          {...actions}
          change="close"
          keep={pending}
          offered={open}
        />
        <ChangeListener
          {...actions}
          retry
          change={change}
          offered={unapplied || Boolean(reason)}
        />
      </div>
      {(pending || reason) && (
        <div className="flex min-w-0 flex-col gap-2 @md:col-span-2">
          {unapplied && (
            <NotificationCard
              type="warning"
              icon={<IconAlertTriangle />}
              title={`The receiver isn't confirmed ${done}.`}
              description={
                <>
                  {reason && <p className="m-0 wrap-anywhere">{reason}</p>}
                  <p className="m-0">
                    Press Retry to write the receiver&apos;s settings. The
                    engine doesn&apos;t retry by itself, but the next change to
                    a source, organisation, ingest rule or credential writes
                    them too.
                    {!reason && ' If Retry fails, the engine log says why.'}
                  </p>
                </>
              }
            />
          )}
          {!unapplied && reason && (
            <NotificationCard
              type="warning"
              icon={<IconAlertTriangle />}
              title={`${label} is ${done}, but the apps did not all follow`}
              description={
                <>
                  <p className="m-0 wrap-anywhere">{reason}</p>
                  <p className="m-0">Press Retry to write them again.</p>
                </>
              }
            />
          )}
          {restarts.length > 0 && (
            <NotificationCard
              type="warning"
              icon={<IconAlertTriangle />}
              title={`Restart the receiver to ${change} ${label}`}
              description={
                <div className="flex flex-col items-start gap-2 text-sm">
                  <RestartCommand commands={restarts} />
                  <Button size="small" onClick={() => void refresh()}>
                    Check again
                  </Button>
                </div>
              }
            />
          )}
        </div>
      )}
    </li>
  );
};

/** The receiver's token listeners, for a system-wide reader of organisations. */
export const IngestListeners = () => {
  const { isAuthorized } = useRbac({
    action: RbacProtected.rbacActions.org_read,
  });
  const { data, error, errorUpdateCount, isFetching, refetch } =
    useFetchIngestListeners({ queryEnabled: isAuthorized });

  // The engine answers 403 to a session scoped to an organisation, which sees no listeners.
  const forbidden = error instanceof ApiError && error.status === 403;
  // The count outlives the error, which a retry in flight clears.
  const lost = !data && errorUpdateCount > 0;
  const stale = Boolean(data && error);
  if (!isAuthorized || forbidden || (!data && !lost)) return null;

  const listeners = data?.items ?? [];
  const unreadable = listeners.find((l) => l.closed_reason)?.closed_reason;
  const cause = error ? ` ${error.message.replace(/\.?$/, '.')}` : '';
  const readAgain = (
    <Button
      className="mt-3"
      loading={isFetching}
      onClick={() => void refetch()}
    >
      Retry
    </Button>
  );

  return (
    <SectionCard
      title="Ingest listeners"
      description="The receiver inputs that can require a token, shared by every organisation. A closed listener has no credential and rejects senders."
    >
      {lost && (
        <GenericErrorCard
          title="Couldn't load listener status"
          description={`The receiver keeps running with its current settings, but the console can't show them.${cause} Press Retry, and if it keeps failing check the engine log.`}
        >
          {readAgain}
        </GenericErrorCard>
      )}
      {stale && (
        <GenericErrorCard
          title="Couldn't read the listeners again"
          description={`This is the last state read, so nothing can be changed from it.${cause}`}
        >
          {readAgain}
        </GenericErrorCard>
      )}
      {unreadable && (
        <GenericErrorCard
          title="Open listeners will start rejecting senders"
          description="At the engine's next settings write, every listener requires a token and senders without one are rejected. Until then the receiver keeps what it has."
        >
          <p className="text-sm text-gray-500 wrap-anywhere">
            {`${unreadable} Then press Retry.`}
          </p>
          {readAgain}
        </GenericErrorCard>
      )}
      <ul className="@container flex flex-col divide-y divide-foreground/10 dark:divide-dark-foreground/10">
        {listeners.map((listener) => (
          <ListenerRow
            key={listener.name}
            listener={listener}
            unreadable={Boolean(unreadable)}
            stale={stale}
          />
        ))}
      </ul>
    </SectionCard>
  );
};
