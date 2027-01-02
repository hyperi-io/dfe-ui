import {
  formatEpochSecondsAgo,
  formatEpochSecondsLocal,
} from '@/core/helpers/date.helpers';
import { RuleFault } from '@/Hunts/components/ViewHuntTabs/RuleFault';
import { cn } from '@/core/utils/style';
import { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import { useFetchHuntRunState } from '@/Hunts/hooks/useFetchHuntRunState';
import { useNow } from '@/Hunts/hooks/useNow';
import { ruleTitle } from '@/Hunts/utils/ruleTitle';
import { IconExternalLink } from '@repo/dfe-icons';
import Link from 'next/link';
import type { ReactNode } from 'react';

const dataListTermStyle =
  'font-medium text-foreground/40 dark:text-dark-foreground/40';
const mutedStyle = 'text-foreground/60 dark:text-dark-foreground/60';
const EmptyData = ({ text = 'None' }: { text?: string }) => (
  <span className={mutedStyle}>{text}</span>
);

/** When the hunt last fired and next fires, what the last run wrote, and whether one is on its way. */
const HuntRunRows = ({
  name,
  fault,
}: {
  name: string;
  /** Why the hunt can't fire, as the hunt's own detail has it. */
  fault?: string;
}) => {
  const { run, isLoading, error } = useFetchHuntRunState({ name });
  const now = useNow();

  let fired: ReactNode;
  let next: ReactNode;
  let rows: ReactNode;
  let status: ReactNode;
  if (isLoading) {
    fired = next = rows = status = <EmptyData text="Loading" />;
  } else if (error && !run) {
    fired = <span className="text-error">Could not read the run state</span>;
    next = rows = status = <EmptyData text="Not available" />;
  } else if (!run) {
    fired = next = rows = status = <EmptyData text="Not available" />;
  } else {
    // A stopped or disabled hunt has a schedule and no coming run.
    next =
      run.enabled === false || run.auto_disabled_at != null ? (
        <EmptyData text="None while the hunt is off" />
      ) : run.next_due == null ? (
        <EmptyData text="Not scheduled" />
      ) : (
        formatEpochSecondsLocal(run.next_due)
      );
    fired =
      run.last_run == null ? (
        <EmptyData text="Never run" />
      ) : (
        <span className="flex flex-wrap items-baseline gap-x-3">
          <span>{formatEpochSecondsLocal(run.last_run)}</span>
          <span className={mutedStyle}>
            {formatEpochSecondsAgo(run.last_run, now)}
          </span>
        </span>
      );
    rows =
      run.last_run_rows == null ? (
        <EmptyData />
      ) : (
        run.last_run_rows.toLocaleString()
      );
    status = run.running ? (
      <span className="font-medium">Running now</span>
    ) : run.run_requested ? (
      <span className="font-medium">Run queued</span>
    ) : (
      <EmptyData text="Idle" />
    );
  }

  return (
    <>
      <dt className={dataListTermStyle}>Last Fired:</dt>
      <dd>{fired}</dd>
      <dt className={dataListTermStyle}>Next Run:</dt>
      <dd>{next}</dd>
      <dt className={dataListTermStyle}>Rows Written:</dt>
      <dd>{rows}</dd>
      <dt className={dataListTermStyle}>Run Status:</dt>
      <dd>
        {status}
        {error && run && (
          <p className="m-0 text-error">
            Couldn&apos;t be read again. This is the last answer.
          </p>
        )}
      </dd>
      {(run?.error || fault) && (
        <>
          <dt className={dataListTermStyle}>Error:</dt>
          <dd className="text-error break-words">{run?.error || fault}</dd>
        </>
      )}
    </>
  );
};

export const ConfigurationDetailsTabContent = ({
  name,
  display_name,
  cron,
  log_buffer,
  global_target_table_name,
  global_source_table_name,
  customers,
  rules,
  error,
}: THuntDetailResponse) => {
  const faulted = rules?.filter((rule) => rule.fault) ?? [];
  const cronText = Array.isArray(cron) ? cron.join(', ') : cron;
  return (
    <div className="relative h-full min-h-0">
      <dl className="grid grid-cols-[200px_1fr] gap-x-6 gap-y-1 mb-4">
        <dt className={dataListTermStyle}>File Pathname:</dt>
        <dd>{name}</dd>
        <dt className={dataListTermStyle}>Display Name:</dt>
        <dd>{display_name ? display_name : <EmptyData />}</dd>
        <dt className={dataListTermStyle}>Cron:</dt>
        <dd>{cronText ? cronText : <EmptyData />}</dd>
        <HuntRunRows name={name} fault={error} />
        <dt className={dataListTermStyle}>Log Buffer:</dt>
        <dd>{log_buffer ? log_buffer : <EmptyData />}</dd>
        <dt className={dataListTermStyle}>Global Target Table Name:</dt>
        <dd>
          {global_target_table_name ? (
            global_target_table_name
          ) : (
            <EmptyData text="System Default" />
          )}
        </dd>
        <dt className={dataListTermStyle}>Global Source Table Name:</dt>
        <dd>
          {global_source_table_name ? global_source_table_name : <EmptyData />}
        </dd>
        <dt className={dataListTermStyle}>Customers:</dt>
        <dd>{customers ? customers.join(', ') : <EmptyData />}</dd>
        <dt className={dataListTermStyle}>Rules:</dt>
        <dd>
          {rules && rules.length > 0 ? (
            <>
              <ul className="flex flex-wrap items-center gap-1">
                {rules.map((rule) => (
                  <li
                    className={cn(
                      //Chip
                      'bg-foreground/10 dark:bg-dark-foreground/10 rounded-md hover:bg-foreground/20 dark:hover:bg-dark-foreground/20',
                      // Text
                      'text-sm min-w-0 max-w-full',
                    )}
                    key={rule.rule_name}
                  >
                    <Link
                      className={cn(
                        'text-foreground dark:text-dark-foreground h-full w-full px-2 py-0.5 flex gap-2 items-center',
                      )}
                      href={`/rules?name=${rule.rule_name}`}
                      title={rule.rule_name}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      <span className="min-w-0 wrap-anywhere">
                        {ruleTitle(rule)}
                      </span>
                      <IconExternalLink className="shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyData />
          )}
          {faulted.map((rule) => (
            <RuleFault key={rule.rule_name} rule={rule} named />
          ))}
        </dd>
      </dl>
    </div>
  );
};
