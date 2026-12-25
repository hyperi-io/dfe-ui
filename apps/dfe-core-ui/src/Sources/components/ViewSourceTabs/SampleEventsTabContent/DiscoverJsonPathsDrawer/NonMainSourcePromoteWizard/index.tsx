import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { useListSourcesContext } from '@/Sources/contexts/ListSourcesContext';
import { TJsonPathsResponse } from '@/Sources/hooks/useFetchJsonPaths/types';
import { TPromoteFieldResponse } from '@/Sources/hooks/usePromoteFields/types';
import { App, Tabs } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DiscoverJsonPathsDetails } from './DiscoverJsonPathsDetails';
import { PromoteJsonPaths } from './PromoteJsonPathsDetails';

type ActiveTab = 'discover' | 'review';

export const NonMainSourcePromoteWizard = ({
  onChange,
  onSuccess,
}: {
  onSuccess?: (response?: TPromoteFieldResponse) => void;
  onChange?: (isChanged: boolean) => void;
}) => {
  const { selectedSourceName, selectedSourceVersion } = useListSourcesContext();
  const [attachedSchemaPath, setAttachedSchemaPath] = useState<string | null>(
    null,
  );
  const { notification } = App.useApp();
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [canPromote, setCanPromote] = useState(false);
  const [promoteTestResponse, setPromoteTestResponse] =
    useState<TPromoteFieldResponse | null>(null);
  const [jsonPaths, setJsonPaths] = useState<TJsonPathsResponse | null>(null);

  const handleSuccess = useCallback(
    (response: TPromoteFieldResponse) => {
      setActiveTab('discover');
      setCanPromote(false);
      setPromoteTestResponse(null);
      setJsonPaths(null);
      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(String(selectedSourceName)),
          { detail: REVIEW_DETAIL.fieldPromote, review: response },
        );
      } else {
        notification.success({
          title: 'Fields promoted successfully',
          placement: 'bottomLeft',
        });
      }

      onSuccess?.();
    },
    [onSuccess, notification, selectedSourceName],
  );

  useEffect(() => {
    onChange?.(!!promoteTestResponse);
  }, [promoteTestResponse, onChange]);

  return (
    <Tabs
      activeKey={activeTab}
      onChange={(key) => setActiveTab(key as 'discover' | 'review')}
      items={[
        {
          key: 'discover',
          label: 'Discover',
          children: (
            <DiscoverJsonPathsDetails
              selectedSourceName={String(selectedSourceName)}
              selectedSourceVersion={String(selectedSourceVersion)}
              onSuccess={(response) => {
                setCanPromote(true);
                setActiveTab('review');
                setPromoteTestResponse(response);
              }}
              onDataLoad={(response) => {
                setJsonPaths(response);
              }}
              setAttachedSchemaPath={(schemaPath) => {
                setAttachedSchemaPath(schemaPath);
              }}
            />
          ),
        },
        {
          key: 'review',
          label: 'Review',
          disabled: !canPromote,
          children: (
            <PromoteJsonPaths
              selectedSourceName={String(selectedSourceName)}
              selectedSourceVersion={String(selectedSourceVersion)}
              jsonPaths={jsonPaths}
              data={promoteTestResponse}
              onSuccess={handleSuccess}
              attachedSchemaPath={attachedSchemaPath}
            />
          ),
        },
      ]}
    />
  );
};
