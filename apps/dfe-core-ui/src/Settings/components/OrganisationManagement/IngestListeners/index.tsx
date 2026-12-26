import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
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
  TListenerCredential,
} from '@/Settings/hooks/ingestListeners/types';
import { IconAlertTriangle } from '@repo/dfe-icons';
import { Button, Tag } from 'antd';
import { useRef, useState } from 'react';
import { ChangeListener, CHANGES } from './ChangeListener';

const LABELS: Record<TIngestListenerName, string> = {
  http: 'HTTP',
  grpc: 'gRPC',
  otlp: 'OTLP',
  splunk_hec: 'Splunk HEC',
  prometheus_rw: 'Prometheus remote write',
};

const credentials = (count: number) =>
  `${count} ingest ${count === 1 ? 'credential' : 'credentials'}`;

/** What stands between a listener its credentials cover and opening it. */
const howToOpen = (label: string, holders: TListenerCredential[]) => {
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

// A changed env file asks for a recreate, and the command follows the colon.
const bare = (command: string) => command.replace(/^recreate required: /, '');

const ListenerRow = ({
  listener,
  unreadable,
}: {
  listener: TIngestListener;
  unreadable: boolean;
}) => {
  const { name, token_required, credential_count } = listener;
  const holders = listener.credentials ?? [];
  const row = useRef<HTMLLIElement>(null);
  const [written, setWritten] = useState<{
    change: TListenerChange;
    result: TChangedListener;
  }>();
  // No credential covers a closed one, so no sender's token gets in.
  const closed = (token_required || unreadable) && credential_count === 0;
  const open = !token_required && !unreadable;
  const change: TListenerChange = open ? 'open' : 'close';
  // What this session's write left behind, while the list still agrees with it.
  const behind = written?.change === change ? written.result : undefined;
  // The list keeps a restart the receiver has not taken across a reload.
  const restarts = [
    ...new Set([
      ...(listener.restart_required ?? []),
      ...(behind?.restart_required ?? []),
    ]),
  ];
  const failed = Boolean(behind?.apps_sync_error);
  const label = LABELS[name];
  const { verb, done } = CHANGES[change];
  const opening = holders.length > 0 ? ` ${howToOpen(label, holders)}` : '';

  let state = { text: 'Token required', color: 'green' };
  let why = `A sender needs a token from a credential for this listener.${opening}`;
  if (unreadable && credential_count === 0) {
    state = { text: 'Unknown', color: 'default' };
    why = "Not known while the list can't be read.";
  } else if (closed) {
    state = { text: 'Closed', color: 'orange' };
    why =
      'No credential covers it, so every sender is rejected until it is opened or a credential is added.';
  } else if (open) {
    state = { text: 'Open', color: 'blue' };
    why =
      'Anyone who can reach it can send. Adding an ingest credential for it rejects every sender without a token.';
  }
  // What the receiver may still do while it runs the old setting.
  if (failed || restarts.length > 0) {
    state = {
      text: failed ? `${verb} not applied` : `${verb}s at restart`,
      color: 'orange',
    };
    const stale = open
      ? 'The receiver may still ask for a token'
      : 'The receiver may still accept senders without a token';
    why = `${stale}${failed ? '.' : ' until it restarts.'}${opening}`;
  }
  const actions = {
    listener,
    label,
    onDone: () => row.current?.focus(),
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
      {(failed || restarts.length > 0) && (
        <div className="flex min-w-0 flex-col gap-2 @md:col-span-2">
          {failed && (
            <NotificationCard
              type="warning"
              icon={<IconAlertTriangle />}
              title={`Not ${done} yet. The receiver's settings weren't written.`}
              description="The engine log says why. Press Retry to write them again."
            />
          )}
          {restarts.length > 0 && (
            <NotificationCard
              type="warning"
              icon={<IconAlertTriangle />}
              title={`Restart the receiver to ${change} ${label}`}
              description={
                <>
                  <p className="m-0 text-sm">
                    Run this where you manage the deployment:
                  </p>
                  {restarts.map((command) => (
                    <CopyCodeBlock
                      key={command}
                      className="m-0 text-xs"
                      code={bare(command)}
                    />
                  ))}
                </>
              }
            />
          )}
        </div>
      )}
      {/* After the notice in a narrow card, so the command is read before the button that undoes the change. */}
      <div className="flex gap-2 empty:hidden @md:col-start-2 @md:row-start-1 @md:justify-end">
        <ChangeListener
          {...actions}
          change="open"
          offered={closed && !unreadable}
          onChanged={(result) => setWritten({ change: 'open', result })}
        />
        <ChangeListener
          {...actions}
          change="close"
          offered={open}
          onChanged={(result) => setWritten({ change: 'close', result })}
        />
        {written && (
          <ChangeListener
            {...actions}
            retry
            change={written.change}
            offered={failed}
            onChanged={(result) =>
              setWritten({ change: written.change, result })
            }
          />
        )}
      </div>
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
  if (!isAuthorized || forbidden || (!data && !lost)) return null;

  const listeners = data?.items ?? [];
  const unreadable = listeners.find((l) => l.closed_reason)?.closed_reason;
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
          description={`This doesn't change what the receiver accepts.${error ? ` ${error.message}` : ''}`}
        >
          {readAgain}
        </GenericErrorCard>
      )}
      {unreadable && (
        <GenericErrorCard
          title="The list of closed listeners can't be read"
          description="The receiver keeps its last setting until the engine next writes its settings, and that write requires a token on every listener."
        >
          <p className="text-sm text-gray-500 wrap-anywhere">{unreadable}</p>
          {readAgain}
        </GenericErrorCard>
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
