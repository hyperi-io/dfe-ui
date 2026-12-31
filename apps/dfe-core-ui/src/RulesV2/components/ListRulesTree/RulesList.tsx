import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { useListRulesContext } from '@/RulesV2/contexts/ListRulesContextV2';
import { TRuleListItem } from '@/core/hooks/useFetchInfiniteFilteredRulesV2/types';
import { nameAfterDelete } from '@/core/hooks/useSelectFirstItem';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { cn } from '@/core/utils/style';
import { DeleteRuleModal } from '@/RulesV2/components/DeleteRuleModal';
import { IconUrgent } from '@repo/dfe-icons';
import { Tooltip } from '@repo/dfe-shared-ui';
import { App, Spin } from 'antd';
import { EmptyList } from './EmptyList';
import { ErrorList } from './ErrorList';

const SeverityIcon = ({
  severity,
}: {
  severity: TRuleListItem['severity'];
}) => {
  const severityColor = {
    low: 'bg-green-500',
    medium: 'bg-yellow-500',
    high: 'bg-orange-500',
    critical: 'bg-red-500',
  };
  return (
    <Tooltip title={`Severity: ${severity}`}>
      <span
        className={cn(
          'rounded-full p-0.5 text-white',
          severityColor[severity as keyof typeof severityColor] ||
            'text-gray-500',
        )}
      >
        <IconUrgent className="w-4 h-4" />
      </span>
    </Tooltip>
  );
};

export const RulesList = ({
  className,
  isFiltersOpen,
}: {
  className?: string;
  isFiltersOpen?: boolean;
}) => {
  const {
    data: { items: rules },
    error,
    isLoading,
    loadMoreRef,
    isFetchingNextPage,
    selectedRuleName,
    setSelectedRuleName,
    filters,
    hasFilters,
    setFilters,
  } = useListRulesContext();
  const { notification } = App.useApp();

  const filtersHeight = isFiltersOpen ? 215 : 0;
  const { componentHeight } = useSetComponentHeight({
    offset: 175 + filtersHeight,
  });

  if (isLoading && rules.length === 0) {
    return (
      <div className={cn('flex justify-center py-8', className)}>
        <Spin />
      </div>
    );
  }

  if (error) {
    return <ErrorList className={className} message={error.message} />;
  }

  if (rules.length === 0) {
    return (
      <EmptyList
        className={className}
        hasFilters={hasFilters}
        setFilters={setFilters}
        defaultFilters={{
          ...filters,
          search: undefined,
          severity: undefined,
        }}
      />
    );
  }

  return (
    <CustomScrollbar height={componentHeight}>
      <ul className={cn('flex flex-col gap-2 pt-2', className)}>
        {rules.map((rule: TRuleListItem) => {
          const isSelected = selectedRuleName === rule.name;
          return (
            <li key={rule.name} className="w-full">
              <div
                className={cn(
                  'group flex w-full min-w-0 items-center relative gap-1 rounded-md px-2 py-1',
                  'hover:bg-gray-100 dark:hover:bg-gray-800',
                  isSelected && 'bg-gray-200 dark:bg-gray-700',
                )}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 cursor-pointer items-center text-left"
                  onClick={() => setSelectedRuleName(rule.name)}
                >
                  <dl className="w-full min-w-0">
                    <dt className="font-medium truncate flex items-center gap-2">
                      {rule.severity && (
                        <SeverityIcon severity={rule.severity} />
                      )}{' '}
                      {rule.display_name ?? rule.name}
                    </dt>

                    <dd
                      className={cn(
                        'text-[13px] capitalize truncate',
                        rule.description && 'text-gray-500 dark:text-gray-400',
                        !rule.description && 'text-gray-400 dark:text-gray-500',
                      )}
                    >
                      {rule.description || 'No description'}
                    </dd>
                  </dl>
                </button>
                <div className="absolute top-1 right-1 flex w-0 shrink-0 gap-x-1 overflow-hidden group-hover:w-auto group-hover:overflow-visible group-focus-within:w-auto group-focus-within:overflow-visible">
                  <DeleteRuleModal
                    rule={rule}
                    associatedHuntCount={rule.associated_hunt_count}
                    onSuccess={() => {
                      if (selectedRuleName === rule.name) {
                        setSelectedRuleName(nameAfterDelete(rules, rule.name));
                      }
                      notification.success({
                        title: `Rule ${rule.display_name ?? rule.name} deleted successfully`,
                        placement: 'bottomLeft',
                      });
                    }}
                  />
                </div>
              </div>
            </li>
          );
        })}
        <div ref={loadMoreRef} className="flex justify-center h-4">
          {isFetchingNextPage && <Spin size="small" />}
        </div>
      </ul>
    </CustomScrollbar>
  );
};
