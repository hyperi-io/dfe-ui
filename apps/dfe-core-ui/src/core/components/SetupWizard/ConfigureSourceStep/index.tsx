import { AddFromCatalogueContent } from '@/core/components/AddFromCatalogueContent';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { NotificationCard } from '@/core/components/NotificationCard';
import { SkipForNow } from '@/core/components/SetupWizard/SkipForNow';
import type { TCatalogueBulkSourceResponse } from '@/core/hooks/useCreateBulkSourceFromCatalogue/types';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { IconArrowLeft } from '@repo/dfe-icons';
import { Alert, Button, Card } from 'antd';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getCreatedSourceCount,
  rememberCreatedSources,
  subscribeCreatedSourceCount,
} from './createdSources';
import { TagSelect } from './TagSelect';

export const ConfigureSourceStep = ({
  goPrevious,
  goNext,
}: {
  goPrevious: () => void;
  goNext: () => void;
}) => {
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<TCatalogueBulkSourceResponse['failed']>(
    [],
  );
  const [isUploading, setIsUploading] = useState(false);
  // An upload answered after the step was left must not move the wizard.
  const onStep = useRef(true);
  useEffect(() => {
    onStep.current = true;
    return () => {
      onStep.current = false;
    };
  }, []);
  // Kept once sources are created, so rejected ones can be corrected and sent again.
  const [pickerShown] = useState(() => getCreatedSourceCount() === null);
  const createdCount = useSyncExternalStore(
    subscribeCreatedSourceCount,
    getCreatedSourceCount,
    () => null,
  );

  const { componentHeight } = useSetComponentHeight({
    offset: 200,
  });
  return (
    <Card
      classNames={{
        root: 'w-3/4 my-4',
        body: 'flex flex-col gap-2',
      }}
    >
      <h1 className="text-2xl font-light">Configure Source</h1>

      {createdCount !== null && (
        <NotificationCard
          type="success"
          title="Sources created"
          description={`${createdCount} sources created successfully`}
        />
      )}
      {failed.length > 0 && (
        <Alert
          type="error"
          showIcon
          title="Some sources were not created"
          description={failed.map(({ entry, message }) => (
            <p key={entry}>
              {entry}: {message}
            </p>
          ))}
        />
      )}
      {pickerShown && (
        <CustomScrollbar maxHeight={componentHeight}>
          {selectedTags.size === 0 && (
            <TagSelect
              onChange={(tag) =>
                setSelectedTags((prev) => new Set([...prev, tag]))
              }
            />
          )}

          {selectedTags.size > 0 && (
            <AddFromCatalogueContent
              filters={{ tags: Array.from(selectedTags) }}
              onPendingChange={setIsUploading}
              onSuccess={(data) => {
                if (onStep.current && !data.failed.length) goNext();
              }}
              responseController={{
                displayEnabled: false,
                setResponse: (data) => {
                  setFailed(data.failed);
                  // Held sources are not created yet, so they are not counted.
                  if (data.created.length) {
                    rememberCreatedSources(
                      (getCreatedSourceCount() ?? 0) + data.created.length,
                    );
                  }
                },
              }}
            />
          )}
        </CustomScrollbar>
      )}
      <div className="flex flex-row justify-between mt-2">
        <Button
          type="text"
          className="text-light p-0 pr-2"
          disabled={isUploading}
          onClick={goPrevious}
        >
          <IconArrowLeft /> Back
        </Button>

        <div className="flex flex-row gap-4 ml-auto">
          <SkipForNow goNext={goNext} disabled={isUploading} />
        </div>
      </div>
    </Card>
  );
};
