import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useFetchInfiniteFilteredSources } from '@/core/hooks/useFetchInfiniteFilteredSources';
import { Button, Select, SelectProps } from 'antd';
import { useEffect, useMemo, useState } from 'react';

const SCROLL_LOAD_THRESHOLD = 50;
// The engine's largest page: a page filtered down to nothing would never scroll to the next.
const WHOLE_LIST = 1000;

export const SourceSelect = ({
  withDormant = false,
  ...props
}: SelectProps & {
  /** Also offer dormant sources that have a table, which hunts can read. */
  withDormant?: boolean;
}) => {
  const [search, setSearch] = useState<string>('');
  const {
    data: { items: sources = [] } = {},
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isSearchPending,
    error,
    refetch,
  } = useFetchInfiniteFilteredSources({
    search,
    status: withDormant ? undefined : 'enabled',
    page_size: withDormant ? WHOLE_LIST : undefined,
  });

  // Filtered here, a page can leave too few options to scroll to the next.
  useEffect(() => {
    if (withDormant && hasNextPage && !isFetchingNextPage && !error) {
      void fetchNextPage();
    }
  }, [withDormant, hasNextPage, isFetchingNextPage, error, fetchNextPage]);

  const handlePopupScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const target = event.target as HTMLDivElement;
    const { scrollTop, scrollHeight, clientHeight } = target;
    const isNearBottom =
      scrollTop + clientHeight >= scrollHeight - SCROLL_LOAD_THRESHOLD;

    if (isNearBottom && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  };

  const sourcesOptions = useMemo(() => {
    // A dormant source has a table only once a version of it has been deployed.
    const offered = withDormant
      ? sources.filter(
          (source) =>
            source.enabled ||
            (source.state === 'dormant' && !!source.deployed_version),
        )
      : sources;
    return offered.map((source) => ({
      label:
        source.state === 'dormant' ? `${source.name} (dormant)` : source.name,
      value: source.name,
    }));
  }, [sources, withDormant]);

  return (
    <RbacProtected action={RbacProtected.rbacActions.source_read}>
      <RbacProtected.Unrestricted>
        <Select
          placeholder="Select source"
          {...props}
          // The engine matches more than the name, so only a list from before the last keystroke is filtered here.
          showSearch={{
            onSearch: setSearch,
            filterOption: isSearchPending,
            optionFilterProp: 'label',
          }}
          loading={isLoading}
          options={sourcesOptions}
          popupRender={(menu) => (
            <>
              {error && (
                <div className="flex flex-col gap-2 p-2">
                  <ApiErrorNotification error={error} />
                  <Button size="small" onClick={() => void refetch()}>
                    Try again
                  </Button>
                </div>
              )}
              {menu}
            </>
          )}
          onPopupScroll={handlePopupScroll}
        />
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted tooltip={{ show: true, placement: 'top' }}>
        <Select disabled placeholder="Select source" {...props} />
      </RbacProtected.Restricted>
    </RbacProtected>
  );
};
