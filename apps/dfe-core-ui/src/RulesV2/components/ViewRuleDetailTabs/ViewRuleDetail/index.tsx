import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { NotificationCard } from '@/core/components/NotificationCard';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { TRuleDetail } from '@/RulesV2/hooks/useFetchRuleDetail/types';
import { IconAlertCircle } from '@repo/dfe-icons';
import { cn } from '@repo/dfe-shared-ui';

const dataListTermStyle =
  'font-medium text-foreground/40 dark:text-dark-foreground/40';

const dataListValueStyle = 'min-w-0 wrap-anywhere mb-2 @sm:mb-0';

const codeValueStyle =
  'text-xs font-mono bg-foreground/5 dark:bg-dark-foreground/5 p-2 rounded-md';

export const ViewRuleDetail = ({ ruleDetail }: { ruleDetail: TRuleDetail }) => {
  const { componentHeight } = useSetComponentHeight({
    offset: 100,
  });

  return (
    <CustomScrollbar height={componentHeight} className="flex flex-col gap-4">
      <div className="@container flex flex-col gap-4">
        <dl className="grid grid-cols-1 @sm:grid-cols-[140px_minmax(0,1fr)] @xl:grid-cols-[140px_minmax(0,1fr)_140px_minmax(0,1fr)] gap-x-6 gap-y-1">
          <dt className={dataListTermStyle}>Name:</dt>
          <dd className={dataListValueStyle}>{ruleDetail.name}</dd>
          <dt className={dataListTermStyle}>Severity:</dt>
          <dd className={dataListValueStyle}>{ruleDetail.severity}</dd>
          {ruleDetail.description && (
            <>
              <dt className={dataListTermStyle}>Description:</dt>
              <dd className={cn(dataListValueStyle, '@xl:col-span-3')}>
                {ruleDetail.description}
              </dd>
            </>
          )}
          {ruleDetail.where_clause && (
            <>
              <dt className={dataListTermStyle}>Where Clause:</dt>
              <dd
                className={cn(
                  dataListValueStyle,
                  codeValueStyle,
                  !ruleDetail.cel_filter && '@xl:col-span-3',
                )}
              >
                {ruleDetail.where_clause}
              </dd>
            </>
          )}
          {ruleDetail.cel_filter && (
            <>
              <dt className={dataListTermStyle}>CEL Filter:</dt>
              <dd
                className={cn(
                  dataListValueStyle,
                  codeValueStyle,
                  !ruleDetail.where_clause && '@xl:col-span-3',
                )}
              >
                {ruleDetail.cel_filter}
              </dd>
            </>
          )}
        </dl>
      </div>

      {ruleDetail.warnings && ruleDetail.warnings.length > 0 && (
        <NotificationCard
          title={
            <span className="flex items-center gap-x-2">
              <IconAlertCircle /> Warnings
            </span>
          }
          description={
            <>
              <ul className="text-xs list-disc list-inside ">
                {ruleDetail.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </>
          }
          type="warning"
        />
      )}

      {ruleDetail.sql_errors && ruleDetail.sql_errors.length > 0 && (
        <NotificationCard
          title={
            <span className="flex items-center gap-x-2">
              <IconAlertCircle /> SQL Errors
            </span>
          }
          description={
            <>
              <ul className="text-xs list-disc list-inside ">
                {ruleDetail.sql_errors.map((error) => (
                  <li key={error.message}>{error.message}</li>
                ))}
              </ul>
            </>
          }
          type="error"
        />
      )}
    </CustomScrollbar>
  );
};
