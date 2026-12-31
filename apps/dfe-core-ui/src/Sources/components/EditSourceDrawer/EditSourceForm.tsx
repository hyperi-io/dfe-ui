import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { NotificationCard } from '@/core/components/NotificationCard';
import { GenericErrorCard } from '@/core/components/GenericError';
import { ReadErrorNotice } from '@/Sources/components/ReadErrorNotice';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import {
  CreateUpdateSourceForm,
  CreateUpdateSourceFormData,
} from '@/Sources/components/CreateUpdateSourceForm';
import { useListSourcesContext } from '@/Sources/contexts/ListSourcesContext';
import { useSourceDetailsContext } from '@/Sources/contexts/SourceDetailsContext';
import { useUpdateSource } from '@/Sources/hooks/useUpdateSource';
import { TSourceUpdateResponse } from '@/Sources/hooks/useUpdateSource/types';
import { awaitsReview } from '@/core/components/AwaitingReview';
import { keepStoredFields } from '@/Sources/utils/transformSourceData/keepStoredFields';
import { transformSourceFormDataToRequestBody } from '@/Sources/utils/transformSourceData/transformSourceFormDataToRequestBody';
import { transformSourceRequestBodyToFormData } from '@/Sources/utils/transformSourceData/transformSourceRequestBodyToFormData';
import { useQueryClient } from '@tanstack/react-query';
import { Spin } from 'antd';
import { useState } from 'react';

interface EditSourceFormProps {
  onSuccess?: (response: TSourceUpdateResponse) => void;
}

export const EditSourceForm = ({ onSuccess }: EditSourceFormProps) => {
  const { componentHeight } = useSetComponentHeight({
    offset: 125,
  });
  const queryClient = useQueryClient();
  const {
    selectedSourceName: source_name,
    selectedSourceVersion: source_version,
    setSelectedSource,
  } = useListSourcesContext();

  const {
    sourceDetail: sourceDetailData,
    isLoadingSourceDetail,
    errorSourceDetail,
    refetchSourceDetail,
  } = useSourceDetailsContext();

  // The form and its save both work from the version as it was opened, however often it is read again.
  const [opened, setOpened] = useState(sourceDetailData);
  if (
    sourceDetailData &&
    (opened?.source !== sourceDetailData.source ||
      opened.selected !== sourceDetailData.selected)
  ) {
    setOpened(sourceDetailData);
  }

  const {
    mutate: updateSource,
    isPending: isUpdatingSource,
    error: updateSourceError,
    reset: resetUpdateSource,
  } = useUpdateSource({
    openedOn: opened,
    onSuccess: (response) => {
      // A held version is not on main yet, so the page stays on the one it shows.
      if (!awaitsReview(response)) {
        setSelectedSource({
          source_name: response.source,
          source_version: response.current,
        });
        void queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.sources.source({
            name: response.source,
            version: source_version,
          }),
        });
      }
      onSuccess?.(response);
    },
  });

  const handleUpdateSource = (values: CreateUpdateSourceFormData) => {
    updateSource(
      keepStoredFields(transformSourceFormDataToRequestBody(values), opened),
    );
  };
  if (isLoadingSourceDetail)
    return (
      <div className="flex items-center justify-center h-full">
        <Spin />
      </div>
    );
  if (errorSourceDetail && !sourceDetailData)
    return (
      <GenericErrorCard
        title="Error fetching source detail"
        description={errorSourceDetail.message}
      />
    );

  // A write lands on the current version, so an older one is not offered for editing.
  if (opened && opened.selected !== opened.current) {
    return (
      <NotificationCard
        className="mt-4"
        type="info"
        title={`Version ${opened.selected} is not the current one`}
        description={`Select version ${opened.current} to edit this source.`}
      />
    );
  }

  const initialValues = transformSourceRequestBodyToFormData(opened);
  return (
    <CustomScrollbar height={componentHeight} className="flex flex-col gap-4">
      {errorSourceDetail && (
        <div className="mt-4">
          <ReadErrorNotice
            title="Error fetching source detail"
            error={errorSourceDetail}
            onRetry={refetchSourceDetail}
          />
        </div>
      )}
      <CreateUpdateSourceForm
        key={`${source_name}@${opened?.selected}`}
        disabledFields={{
          source: true,
          origin: true,
          fetcher: {
            topic: opened?.current_table_topic_type === 'own' && true,
          },
          receiver_ui_config: {
            table: opened?.current_table_topic_type === 'own' && true,
          },
        }}
        initialValues={initialValues}
        onFinish={handleUpdateSource}
        onValuesChange={resetUpdateSource}
        isPending={isUpdatingSource}
        error={updateSourceError}
        buttonLabel="Update Source"
        hasReset={true}
        submitDisabled={!!errorSourceDetail}
      />
    </CustomScrollbar>
  );
};
