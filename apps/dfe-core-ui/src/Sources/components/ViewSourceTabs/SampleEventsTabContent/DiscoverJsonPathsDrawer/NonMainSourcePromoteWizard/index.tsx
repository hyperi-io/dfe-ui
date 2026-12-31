import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { usePromoteRowsContext } from '@/Sources/components/ViewSourceTabs/contexts/PromoteRows.context';
import { useListSourcesContext } from '@/Sources/contexts/ListSourcesContext';
import { TJsonPathsResponse } from '@/Sources/hooks/useFetchJsonPaths/types';
import { TPromoteFieldResponse } from '@/Sources/hooks/usePromoteFields/types';
import { App, Tabs } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DiscoverJsonPathsDetails } from './DiscoverJsonPathsDetails';
import { PromoteJsonPaths } from './PromoteJsonPathsDetails';
import { outcomeTitle } from './outcomeTitle';
import { PromoteOutcomeNotice } from './PromoteOutcomeNotice';

type ActiveTab = 'discover' | 'review';

export const NonMainSourcePromoteWizard = ({
  isWriting,
  onChange,
  onSuccess,
}: {
  /** A promote is running, which holds the reader on its tab. */
  isWriting: boolean;
  onSuccess?: (response?: TPromoteFieldResponse) => void;
  onChange?: (isChanged: boolean) => void;
}) => {
  const { selectedSourceName, selectedSourceVersion } = useListSourcesContext();
  const { handleClearFieldsToPromote, handleRemovePromoteField } =
    usePromoteRowsContext();
  const { notification } = App.useApp();
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  // A preview holds only for the schema it was run against.
  const [preview, setPreview] = useState<{
    response: TPromoteFieldResponse;
    schemaPath: string;
  } | null>(null);
  const [partial, setPartial] = useState<TPromoteFieldResponse | null>(null);
  const [jsonPaths, setJsonPaths] = useState<TJsonPathsResponse | null>(null);

  const handleSuccess = useCallback(
    (response: TPromoteFieldResponse) => {
      const promoted = response.results.filter(({ status }) => status === 'ok');
      const failed = promoted.length < response.results.length;
      setActiveTab('discover');
      setPreview(null);
      setJsonPaths(null);
      setPartial(failed ? response : null);

      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(String(selectedSourceName)),
          { detail: REVIEW_DETAIL.fieldPromote, review: response },
        );
      } else if (!failed) {
        notification.success({
          title: 'Fields promoted successfully',
          placement: 'bottomLeft',
        });
      } else {
        // The drawer goes when the source moves to its new version.
        notification[promoted.length ? 'warning' : 'error']({
          title: outcomeTitle(promoted.length, response.results.length),
          description: `Not promoted: ${response.results
            .filter(({ status }) => status !== 'ok')
            .map(({ json_path }) => json_path)
            .join(', ')}`,
          placement: 'bottomLeft',
          duration: 0,
        });
      }

      if (failed) {
        // What failed stays selected, to be fixed and tried again.
        promoted.forEach(({ json_path }) =>
          handleRemovePromoteField(json_path),
        );
        return;
      }
      handleClearFieldsToPromote();
      onSuccess?.();
    },
    [
      onSuccess,
      notification,
      selectedSourceName,
      handleClearFieldsToPromote,
      handleRemovePromoteField,
    ],
  );

  useEffect(() => {
    onChange?.(!!preview);
  }, [preview, onChange]);

  return (
    <>
      {partial && <PromoteOutcomeNotice response={partial} />}
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'discover' | 'review')}
        items={[
          {
            key: 'discover',
            label: 'Discover',
            disabled: isWriting && activeTab !== 'discover',
            children: (
              <DiscoverJsonPathsDetails
                selectedSourceName={String(selectedSourceName)}
                selectedSourceVersion={String(selectedSourceVersion)}
                onSuccess={(response, schemaPath) => {
                  setPartial(null);
                  setActiveTab('review');
                  setPreview({ response, schemaPath });
                }}
                onDataLoad={(response) => {
                  setJsonPaths(response);
                }}
                onSchemaChange={(schemaPath) => {
                  setPreview((held) =>
                    held?.schemaPath === schemaPath ? held : null,
                  );
                }}
              />
            ),
          },
          {
            key: 'review',
            label: 'Review',
            disabled: !preview,
            children: (
              <PromoteJsonPaths
                selectedSourceName={String(selectedSourceName)}
                selectedSourceVersion={String(selectedSourceVersion)}
                jsonPaths={jsonPaths}
                data={preview?.response ?? null}
                onSuccess={handleSuccess}
                attachedSchemaPath={preview?.schemaPath || null}
              />
            ),
          },
        ]}
      />
    </>
  );
};
