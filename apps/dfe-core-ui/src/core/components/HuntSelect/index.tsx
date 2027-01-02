import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useFetchInfiniteFilteredHunts } from '@/core/hooks/useFetchInfiniteFilteredHunts';
import { Button, Select, SelectProps } from 'antd';
import { useMemo, useState } from 'react';

const SCROLL_LOAD_THRESHOLD = 4;

export const HuntSelect = ({ ...props }: SelectProps) => {
  const [search, setSearch] = useState('');
  const {
    data: { items: hunts = [] },
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    error,
    isSearching,
    refetch,
  } = useFetchInfiniteFilteredHunts({ search });

  const handlePopupScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const target = event.target as HTMLDivElement;
    const { scrollTop, scrollHeight, clientHeight } = target;
    const isNearBottom =
      scrollTop + clientHeight >= scrollHeight - SCROLL_LOAD_THRESHOLD;

    if (isNearBottom && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  const options = useMemo(() => {
    // Enter takes the first option, so none may answer an earlier search.
    if (isSearching) return [];
    return hunts.map((hunt) => ({
      label: hunt.display_name,
      value: hunt.name,
    }));
  }, [hunts, isSearching]);

  return (
    <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
      <RbacProtected.Unrestricted>
        <Select
          {...props}
          options={options}
          notFoundContent={isSearching ? 'Searching...' : undefined}
          loading={isLoading || isSearching}
          // The engine searches more than the title, so all its matches stay.
          showSearch={{
            onSearch: setSearch,
            filterOption: false,
          }}
          onPopupScroll={handlePopupScroll}
        />
        {error && (
          <div className="flex flex-col items-start gap-2">
            <ApiErrorNotification error={error} />
            <Button onClick={() => void refetch()}>Try again</Button>
          </div>
        )}
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted tooltip={{ show: true }}>
        <Select disabled {...props} />
      </RbacProtected.Restricted>
    </RbacProtected>
  );
};
