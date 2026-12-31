import { NotificationCard } from '@/core/components/NotificationCard';
import {
  CreateUpdateSourceForm,
  CreateUpdateSourceFormData,
} from '@/Sources/components/CreateUpdateSourceForm';
import { useFetchSourceDetail } from '@/Sources/hooks/useFetchSourceDetail';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { transformSourceRequestBodyToFormData } from '@/Sources/utils/transformSourceData/transformSourceRequestBodyToFormData';
import { Spin } from 'antd';
import { useState } from 'react';

export const CloneSourceContent = ({
  sourceName,
  sourceVersion,
  onFinish,
  onValuesChange,
  isPending,
  error,
}: {
  sourceName: string;
  sourceVersion: string;
  onFinish: (
    values: CreateUpdateSourceFormData,
    original: TSourceVersionDetail,
  ) => void;
  onValuesChange: () => void;
  isPending: boolean;
  error: Error | null;
}) => {
  const title = 'Clone Source';

  const {
    data: latest,
    isLoading: isSourceDetailLoading,
    error: sourceDetailError,
  } = useFetchSourceDetail({
    source_name: sourceName,
    source_version: sourceVersion,
  });

  // The clone is of the source as it was opened, however often it is read again.
  const [sourceDetail, setSourceDetail] = useState(latest);
  if (!sourceDetail && latest) setSourceDetail(latest);

  const stored =
    sourceDetail && transformSourceRequestBodyToFormData(sourceDetail);

  return (
    <>
      <div className="flex flex-col gap-4 mt-4">
        {isSourceDetailLoading && (
          <>
            <Spin /> <span className="sr-only">Loading source detail</span>
          </>
        )}
        {sourceDetailError && (
          <>
            <NotificationCard
              type="error"
              title="Error loading source detail"
              description={sourceDetailError.message}
            />
          </>
        )}

        {!isSourceDetailLoading && !sourceDetailError && !sourceDetail && (
          <NotificationCard
            type="warning"
            title="Unable to clone source"
            description="Source details are not available"
          />
        )}
      </div>

      {stored && (
        <CreateUpdateSourceForm
          onFinish={(values) => onFinish(values, sourceDetail)}
          onValuesChange={onValuesChange}
          isPending={isPending}
          error={error}
          submitDisabled={!!sourceDetailError}
          buttonLabel={title}
          initialValues={{
            ...stored,
            // Hyphen, not underscore: the engine takes a DNS-1123 label.
            source: `${sourceName}-copy`,
            display_name: `Copy - ${stored.display_name}`,
            // A match rule and its aliases belong to one source, so both are asked again.
            match: { field: '', operator: 'equals', value: '' },
            when: null,
            aliases: undefined,
          }}
        />
      )}
    </>
  );
};
