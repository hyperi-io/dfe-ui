import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { isChangeUnconfirmed } from '@/core/config/api/client';
import { App } from 'antd';
import { useEffect, useRef } from 'react';
import { InlineEditSelect } from '@/core/components/Table/InlineEditSelect';
import { useUpdateSchema } from '@/Schemas/hooks/useUpdateSchema';
import { TMetaSchemaUpdateResponse } from '@/Schemas/hooks/useUpdateSchema/types';

interface UpdateCurrentVersionSelectProps {
  versions: { label: string; value: string }[];
  path: string;
  currentVersion: string;
  onSuccess?: (values: TMetaSchemaUpdateResponse) => void;
  editable?: boolean;
}
export const UpdateCurrentVersionSelect = ({
  versions,
  path,
  currentVersion,
  onSuccess,
  editable = true,
}: UpdateCurrentVersionSelectProps) => {
  const { notification } = App.useApp();
  const onScreen = useRef(false);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);
  const {
    mutate: updateSchema,
    error,
    isPending: isUpdatingSchema,
    reset,
  } = useUpdateSchema({
    // The refusal shows here, unless the reader has moved on.
    onError: (refusal) => {
      if (onScreen.current) return;
      notification.error({
        title: `${path} ${isChangeUnconfirmed(refusal) ? 'may not have been' : 'was not'} saved`,
        description: refusal.message,
        placement: 'bottomLeft',
      });
    },
    onSuccess: (values) => {
      // The control shows the stored value, which a held change leaves as it was.
      if (awaitsReview(values)) {
        announceAwaitingReview(notification, reviewTitle(path), {
          detail: REVIEW_DETAIL.schemaUpdate,
          review: values,
        });
      }
    },
  });

  return (
    <div className="flex items-center gap-2">
      <InlineEditSelect
        classNames={{
          select: 'min-w-48',
        }}
        options={versions}
        editable={editable}
        disabled={isUpdatingSchema}
        onChange={(e) => {
          updateSchema(
            {
              schema: { current: e.target.value },
              parameters: { schema_path: path },
            },
            {
              // Dropped once another schema is on screen, whose version it isn't.
              onSuccess: (values) => {
                if (!awaitsReview(values)) onSuccess?.(values);
              },
            },
          );
        }}
        onEdit={() => {
          reset();
        }}
        value={currentVersion}
      />
      {error && (
        <div className="text-error">
          {error.message ?? 'Error updating current version.'}
        </div>
      )}
    </div>
  );
};
