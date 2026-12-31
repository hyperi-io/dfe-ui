import { CreateCustomRuleDrawer } from '@/core/components/CreateCustomRuleDrawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ListRulesProvider } from '@/core/contexts/ListRulesContext';
import { useFetchInfiniteFilteredRules } from '@/core/hooks/useFetchInfiniteFilteredRules';
import { Select, SelectProps } from 'antd';
import { useMemo, useState } from 'react';

const SCROLL_LOAD_THRESHOLD = 50;

interface RuleSelectProps extends SelectProps {
  showCreate?: boolean;
}

export const RuleSelect = ({
  value,
  showCreate = true,
  ...props
}: RuleSelectProps) => {
  const [ruleValue, setRuleValue] = useState<string[] | null>(value ?? null);
  const [search, setSearch] = useState('');
  const {
    data: { items: rules = [] } = {},
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useFetchInfiniteFilteredRules({ search });
  const options = useMemo(() => {
    const fromApi =
      rules?.map((rule) => ({
        label: rule.display_name,
        value: rule.name,
      })) ?? [];
    const selectedIds = Array.isArray(value)
      ? value
      : value != null
        ? [value]
        : [];
    const knownIds = new Set(fromApi.map((option) => option.value));
    const fromInitialValues = selectedIds
      .filter((name) => !knownIds.has(name))
      .map((name) => ({ label: name, value: name }));

    return [...fromInitialValues, ...fromApi];
  }, [rules, value]);

  const handlePopupScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } =
      event.target as HTMLDivElement;
    const isNearBottom =
      scrollTop + clientHeight >= scrollHeight - SCROLL_LOAD_THRESHOLD;

    if (isNearBottom && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  const handleChange = (value: string[]) => {
    setSearch('');
    setRuleValue(value);
    props.onChange?.(value);
  };

  return (
    <RbacProtected action={RbacProtected.rbacActions.rule_read}>
      <RbacProtected.Unrestricted>
        <div className="flex items-center gap-2">
          <Select
            {...props}
            value={ruleValue}
            options={options}
            loading={isLoading}
            // The engine searches every rule, not only the pages read so far.
            showSearch={{
              searchValue: search,
              onSearch: setSearch,
              filterOption: false,
            }}
            onPopupScroll={handlePopupScroll}
            onChange={handleChange}
          />
          {showCreate && (
            <ListRulesProvider>
              <CreateCustomRuleDrawer
                onSuccess={(response) => {
                  handleChange([...(ruleValue ?? []), response.rule.name]);
                }}
                redirectOnCreate={false}
                button={{ type: 'default' }}
                showCreateFromSearch={true}
              />
            </ListRulesProvider>
          )}
        </div>
        {error && <div className="text-error text-sm">{error.message}</div>}
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted tooltip={{ show: true }}>
        <Select disabled {...props} />
      </RbacProtected.Restricted>
    </RbacProtected>
  );
};
