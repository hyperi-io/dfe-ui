import { GenericErrorCard } from '@/core/components/GenericError';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useRbac } from '@/core/components/RbacProtected/hooks/useRbac';
import { SectionCard } from '@/core/components/SectionCard';
import { ApiError } from '@/core/config/api/client';
import { useFetchIngestListeners } from '@/Settings/hooks/ingestListeners';
import {
  TIngestListener,
  TIngestListenerName,
} from '@/Settings/hooks/ingestListeners/types';
import { Tag } from 'antd';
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

const ListenerRow = ({
  listener,
  unreadable,
}: {
  listener: TIngestListener;
  unreadable: boolean;
}) => {
  const { name, token_required, credential_count } = listener;
  const closed = token_required || unreadable;
  // Only a closed listener that no credential lists can be opened.
  const canOpen = token_required && !unreadable && credential_count === 0;
  const label = LABELS[name];

  let why = 'Accepts senders that send no token.';
  if (unreadable) {
    why = 'Closed until the list can be read.';
  } else if (canOpen) {
    why =
      'No credential lists it, so every sender is rejected until it is opened.';
  } else if (closed) {
    why = 'A sender needs a token from a credential that lists it.';
  }

  return (
    <li
      aria-label={`${label} listener`}
      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{label}</span>
          <Tag
            className="m-0"
            color={
              !closed ? 'blue' : canOpen || unreadable ? 'orange' : 'green'
            }
          >
            {closed ? 'Closed' : 'Open'}
          </Tag>
          <span className="text-sm">{credentials(credential_count)}</span>
        </span>
        <span className="text-sm text-foreground/70 dark:text-dark-foreground/70">
          {why}
        </span>
      </div>
      <div className="flex shrink-0 justify-end gap-2">
        <OpenListener listener={name} label={label} canOpen={canOpen} />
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
      description="The receiver inputs that can require a token. A closed listener rejects a sender without one."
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
      <ul className="flex flex-col divide-y divide-foreground/10 dark:divide-dark-foreground/10">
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
