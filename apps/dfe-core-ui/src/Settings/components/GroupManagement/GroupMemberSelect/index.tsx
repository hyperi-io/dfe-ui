import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { getAccountDisplayName } from '@/core/helpers/account.helpers';
import { useFetchInfiniteFilteredAccounts } from '@/Settings/hooks/accounts/useFetchInfiniteFilteredAccounts';
import { Select, SelectProps } from 'antd';
import { useMemo, useState, type ReactNode } from 'react';

const SCROLL_LOAD_THRESHOLD = 4;

export const GroupMemberSelect = (props: SelectProps) => {
  const [search, setSearch] = useState('');
  // A pick clears the search, which empties the options before its label is read.
  const [picked, setPicked] = useState<Record<string, ReactNode>>({});
  const {
    data: { items: accounts = [] },
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isLoading,
    error,
    isSearching,
  } = useFetchInfiniteFilteredAccounts({ search });

  const options = useMemo(() => {
    // Enter takes the first option, so none may answer an earlier search.
    if (isSearching) return [];
    return accounts.map((account) => {
      const displayName = getAccountDisplayName(account);
      return {
        label:
          displayName === account.username
            ? account.username
            : `${displayName} (${account.username})`,
        value: account.username,
      };
    });
  }, [accounts, isSearching]);

  const handlePopupScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const target = event.target as HTMLDivElement;
    const { scrollTop, scrollHeight, clientHeight } = target;
    const isNearBottom =
      scrollTop + clientHeight >= scrollHeight - SCROLL_LOAD_THRESHOLD;

    if (isNearBottom && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  return (
    <RbacProtected action={RbacProtected.rbacActions.account_read}>
      <RbacProtected.Unrestricted>
        <div className="flex flex-col gap-2">
          <Select
            loading={(isLoading && accounts.length === 0) || isSearching}
            disabled={!!error}
            options={options}
            notFoundContent={isSearching ? 'Searching...' : undefined}
            placeholder="Select members"
            showSearch={{
              onSearch: setSearch,
              filterOption: false,
            }}
            mode="multiple"
            onSelect={(value, option) => {
              setPicked((labels) => ({ ...labels, [value]: option?.label }));
              setSearch('');
            }}
            labelRender={({ label, value }) =>
              label ?? picked[String(value)] ?? value
            }
            onPopupScroll={handlePopupScroll}
            {...props}
          />
          {error && <div className="text-error text-sm">{error.message}</div>}
        </div>
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted>
        <NotificationCard
          className="w-full"
          title="You do not have sufficient permissions"
          description="Please contact your administrator to request access."
        />
      </RbacProtected.Restricted>
    </RbacProtected>
  );
};
