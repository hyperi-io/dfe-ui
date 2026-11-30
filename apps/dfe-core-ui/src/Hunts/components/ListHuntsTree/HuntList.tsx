import { DeleteHuntModal } from '@/Hunts/components/DeleteHuntModal';
import { useListHuntsContext } from '@/Hunts/contexts/ListHuntsContext';
import { autoDisableNotice, effectiveEnabled } from '@/Hunts/utils/autoDisable';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { Tooltip } from '@/core/components/Tooltip';
import { THuntListItem } from '@/core/hooks/useFetchInfiniteFilteredHunts/types';
import { nameAfterDelete } from '@/core/hooks/useSelectFirstItem';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { cn } from '@/core/utils/style';
import { IconCapture, IconCaptureOff } from '@repo/dfe-icons';
import { App, Button, Spin } from 'antd';
import { EmptyList } from './EmptyList';
import { ErrorList } from './ErrorList';

export const HuntList = ({
  className,
  isFiltersOpen,
}: {
  className?: string;
  isFiltersOpen?: boolean;
}) => {
  const {
    data: { items: hunts },
    error,
    isLoading,
    loadMoreRef,
    isFetchingNextPage,
    selectedHuntName,
    setSelectedHuntName,
    filters,
    hasFilters,
    setFilters,
  } = useListHuntsContext();
  const { notification } = App.useApp();

  const filtersHeight = isFiltersOpen ? 125 : 0;

  const { componentHeight } = useSetComponentHeight({
    offset: 175 + filtersHeight,
  });

  if (isLoading && hunts.length === 0) {
    return (
      <div className={cn('flex justify-center py-8', className)}>
        <Spin />
      </div>
    );
  }

  if (error) {
    return <ErrorList className={className} message={error.message} />;
  }

  if (hunts.length === 0) {
    return (
      <EmptyList
        className={className}
        hasFilters={hasFilters}
        setFilters={setFilters}
        defaultFilters={{
          ...filters,
          search: undefined,
          rule: undefined,
        }}
      />
    );
  }

  return (
    <CustomScrollbar height={componentHeight}>
      <ul className={cn('flex flex-col gap-2 pt-2', className)}>
        {hunts.map((hunt: THuntListItem) => {
          const isSelected = selectedHuntName === hunt.name;
          const enabled = effectiveEnabled(hunt);
          const status = enabled ? 'enabled' : 'disabled';
          return (
            <li key={hunt.name} className="w-full">
              <div
                className={cn(
                  'group flex w-full min-w-0 items-center gap-x-1 rounded-md px-2 py-1',
                  'hover:bg-gray-100 dark:hover:bg-gray-800',
                  isSelected && 'bg-gray-200 dark:bg-gray-700',
                )}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 cursor-pointer items-center text-left"
                  onClick={() => setSelectedHuntName(hunt.name)}
                >
                  <Tooltip title={hunt.display_name}>
                    <span className="truncate">{hunt.display_name}</span>
                  </Tooltip>
                </button>
                <div className="flex w-0 shrink-0 items-center gap-x-1 overflow-hidden group-hover:w-auto group-hover:overflow-visible group-focus-within:w-auto group-focus-within:overflow-visible">
                  <DeleteHuntModal
                    hunt={hunt}
                    onSuccess={() => {
                      if (selectedHuntName === hunt.name) {
                        setSelectedHuntName(nameAfterDelete(hunts, hunt.name));
                      }
                      notification.success({
                        title: `Hunt ${hunt.display_name || hunt.name} deleted successfully`,
                        placement: 'bottomLeft',
                      });
                    }}
                  />
                </div>
                <Tooltip
                  destroyOnHidden
                  placement="right"
                  title={
                    hunt.auto_disabled_at != null
                      ? `${autoDisableNotice(hunt.auto_disabled_at, hunt.auto_disabled_reason)} Use Re-enable Hunt to start it again.`
                      : `Hunt is ${status}`
                  }
                >
                  <Button
                    type="default"
                    shape="circle"
                    size="small"
                    htmlType="button"
                    aria-label={`${hunt.display_name || hunt.name}: hunt is ${status}`}
                    className={cn(
                      'shrink-0 p-0.5',
                      enabled
                        ? 'border-success bg-background text-success dark:bg-dark-background'
                        : 'border-gray-500 bg-background-muted text-gray-500 dark:bg-dark-background-muted',
                    )}
                    icon={enabled ? <IconCapture /> : <IconCaptureOff />}
                  />
                </Tooltip>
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
