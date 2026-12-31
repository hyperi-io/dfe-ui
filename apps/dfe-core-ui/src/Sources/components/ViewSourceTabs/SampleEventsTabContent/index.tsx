import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { GenericErrorCard } from '@/core/components/GenericError';
import { NotificationCard } from '@/core/components/NotificationCard';
import { ReadErrorNotice } from '@/Sources/components/ReadErrorNotice';
import { usePromoteRowsContext } from '@/Sources/components/ViewSourceTabs/contexts/PromoteRows.context';
import { useSourceDetailsContext } from '@/Sources/contexts/SourceDetailsContext';
import { isMatchNotSampleable } from '@/Sources/utils/ingestErrors';
import { IconInfoCircle } from '@repo/dfe-icons';
import { Spin } from 'antd';
import { FieldPromoteBanner } from './FieldPromoteBanner';
import { SampleRowsCard } from './SampleRowsCard';

export const SampleEventsTabContent = () => {
  const {
    isMetaSchemaDefined,
    isMainSource,
    canPromoteFields,
    errorSourceDetail,
  } = useSourceDetailsContext();

  const {
    sampleRows,
    isLoadingSampleRows,
    errorSampleRows,
    refetchSampleRows,
  } = usePromoteRowsContext();

  const { fieldsToPromote } = usePromoteRowsContext();

  const showPromoteBanner =
    fieldsToPromote.size > 0 && (isMainSource || canPromoteFields);

  if (isLoadingSampleRows) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spin />
        <p className="sr-only">Loading events</p>
      </div>
    );
  }
  if (!sampleRows && isMatchNotSampleable(errorSampleRows)) {
    // The engine's own sentence: it names when a preview becomes possible.
    return (
      <NotificationCard
        type="info"
        icon={<IconInfoCircle className="w-4 h-4" />}
        title="No preview yet"
        description={errorSampleRows?.message}
      />
    );
  }
  if (!sampleRows && errorSampleRows) {
    return (
      <GenericErrorCard
        title="Error fetching sample events"
        description={errorSampleRows.message}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      {errorSampleRows && (
        <div className="mb-4 shrink-0">
          <ReadErrorNotice
            title="Could not refresh sample events"
            error={errorSampleRows}
            onRetry={() => void refetchSampleRows()}
          />
        </div>
      )}
      {showPromoteBanner && (
        <div className="mb-4 shrink-0">
          <FieldPromoteBanner
            classNames={{ root: 'w-full' }}
            disabled={!!errorSampleRows || !!errorSourceDetail}
          />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-y-3">
        {sampleRows?.rows.length === 0 && (
          <NotificationCard
            title="No sample events"
            description="No records match this source yet."
          />
        )}

        {!isMetaSchemaDefined && (
          <NotificationCard
            icon={<IconInfoCircle className="w-4 h-4" />}
            description={
              <p className="flex gap-2">
                {isMainSource
                  ? 'Source is sampled from'
                  : 'This source has no meta schema defined. Results will be sent to'}
                <span className="font-semibold">
                  {sampleRows?.table ?? 'the shared table'}.
                </span>
              </p>
            }
          />
        )}

        <CustomScrollbar className="min-h-0 flex-1">
          <ul className="flex flex-col gap-y-3 mt-2">
            {sampleRows?.rows.map((row) => (
              <li key={row._uuid as string}>
                <SampleRowsCard row={row} />
              </li>
            ))}
          </ul>
        </CustomScrollbar>
      </div>
    </div>
  );
};
