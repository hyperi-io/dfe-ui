import { AceEditor } from '@/core/components/AceEditor';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { EmptyDetail } from '@/core/components/EmptyDetail';
import { GenericErrorCard } from '@/core/components/GenericError';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { NotificationCard } from '@/core/components/NotificationCard';
import { useListRulesContext } from '@/core/contexts/ListRulesContext';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { useFetchRuleDetail } from '@/Rules/hooks/useFetchRuleDetail';
import { IconAlertCircle } from '@repo/dfe-icons';
import { Spin } from 'antd';
import { RuleDetailActionMenu } from './RuleDetailActionMenu';
import { RuleDetailFields } from './RuleDetailFields';

export const ViewRuleDetail = () => {
  const { selectedRuleName } = useListRulesContext();
  const {
    data: ruleDetail,
    isLoading,
    error,
    refetch,
  } = useFetchRuleDetail({
    name: selectedRuleName,
  });

  const { componentHeight } = useSetComponentHeight({
    offset: 100,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spin />
      </div>
    );
  }

  if (error && !ruleDetail) {
    return (
      <GenericErrorCard
        title="Error fetching rule detail"
        description={error.message}
      />
    );
  }

  if (!ruleDetail) {
    return (
      <EmptyDetail
        title="No rule selected"
        description="Select a rule from the list to view its configuration."
      />
    );
  }

  return (
    <CustomScrollbar height={componentHeight} className="flex flex-col gap-4">
      {error && (
        <ReadErrorNotice
          title="This rule couldn't be read again, so it may be out of date"
          error={error}
          onRetry={() => void refetch()}
        />
      )}
      <div className="flex items-center justify-between">
        <h4 className="flex items-center w-full gap-2 text-lg font-medium">
          <span className="text-foreground/50 dark:text-dark-foreground/50">
            Rule Configuration:
          </span>{' '}
          {ruleDetail.display_name}
        </h4>
        <RuleDetailActionMenu rule={ruleDetail} disabled={!!error} />
      </div>
      <div className="flex flex-col gap-4">
        <RuleDetailFields rule={ruleDetail} />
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
      <AceEditor
        value={ruleDetail.original_sql}
        mode="sql"
        height="300px"
        readOnly
      />
    </CustomScrollbar>
  );
};
