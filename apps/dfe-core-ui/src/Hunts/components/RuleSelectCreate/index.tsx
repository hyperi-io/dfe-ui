import { CreateCustomRuleDrawer } from '@/core/components/CreateCustomRuleDrawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ListRulesProvider } from '@/core/contexts/ListRulesContext';
import { useFetchInfiniteFilteredRules } from '@/core/hooks/useFetchInfiniteFilteredRules';
import { cn } from '@/core/utils/style';
import { Select, SelectProps } from 'antd';
import { useMemo, useState } from 'react';

const SCROLL_LOAD_THRESHOLD = 50;

interface RuleSelectProps extends SelectProps {
  showCreate?: boolean;
  /** Titles by rule name, for chosen rules outside the pages read. */
  titles?: Partial<Record<string, string>>;
}

export const RuleSelect = ({
  value,
  showCreate = true,
  titles,
  ...props
}: RuleSelectProps) => {
  const [ruleValue, setRuleValue] = useState<string[] | null>(value ?? null);
  const [search, setSearch] = useState('');
  // A search answers with its matches alone, so the picked rules keep the names they had.
  const [seen, setSeen] = useState<Record<string, string>>({});
  const {
    data: { items: rules = [] } = {},
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isSearching,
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
      .map((name) => ({ label: titles?.[name] ?? name, value: name }));

    // Enter takes the first option, so none may answer an earlier search.
    if (isSearching) return [];
    // In a search they would read as matches, and Enter would take the first one out.
    return search ? fromApi : [...fromInitialValues, ...fromApi];
  }, [isSearching, rules, search, titles, value]);

  const handlePopupScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } =
      event.target as HTMLDivElement;
    const isNearBottom =
      scrollTop + clientHeight >= scrollHeight - SCROLL_LOAD_THRESHOLD;

    if (isNearBottom && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  const handleSearch = (text: string) => {
    setSeen((names) => ({
      ...names,
      ...Object.fromEntries(
        rules.map(({ name, display_name }) => [name, display_name]),
      ),
    }));
    setSearch(text);
  };

  const handleChange = (value: string[]) => {
    handleSearch('');
    setRuleValue(value);
    props.onChange?.(value);
  };

  return (
    <RbacProtected action={RbacProtected.rbacActions.rule_read}>
      <RbacProtected.Unrestricted>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            {...props}
            // Long titles would otherwise push the buttons out of the drawer.
            className={cn('min-w-0 flex-1 basis-80', props.className)}
            value={ruleValue}
            options={options}
            loading={isLoading || isSearching}
            // The engine searches every rule, not only the pages read so far.
            showSearch={{
              searchValue: search,
              onSearch: handleSearch,
              filterOption: false,
            }}
            labelRender={({ label, value }) =>
              seen[String(value)] ?? label ?? value
            }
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
