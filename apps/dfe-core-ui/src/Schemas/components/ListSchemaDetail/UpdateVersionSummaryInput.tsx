import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { App } from 'antd';
import { InlineEditInput } from '@/core/components/Table/InlineEditInput';
import { useUpdateSchema } from '@/Schemas/hooks/useUpdateSchema';

interface UpdateVersionSummaryInputProps {
  path: string;
  version: string;
  summary: string;
  onSuccess?: () => void;
  editable?: boolean;
}
export const UpdateVersionSummaryInput = ({
  path,
  version,
  summary,
  onSuccess,
  editable = true,
}: UpdateVersionSummaryInputProps) => {
  const { notification } = App.useApp();
  const {
    mutate: updateSchema,
    error,
    isPending: isUpdatingSchema,
    reset,
  } = useUpdateSchema({
    onSuccess: (values) => {
      // The control shows the stored value, which a held change leaves as it was.
      if (awaitsReview(values)) {
        announceAwaitingReview(notification, reviewTitle(path), {
          detail: REVIEW_DETAIL.schemaUpdate,
          review: values,
        });
        return;
      }
      onSuccess?.();
    },
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <InlineEditInput
        classNames={{
          input: 'w-96 max-w-full',
          editContainer: 'min-w-0',
        }}
        editable={editable}
        disabled={isUpdatingSchema}
        // Reopens the editor on the draft the engine turned down.
        aria-invalid={error ? 'true' : undefined}
        onChange={(e) => {
          updateSchema({
            schema: {
              summary: e.target.value,
            },
            parameters: {
              schema_path: path,
              version: version,
            },
          });
        }}
        onEdit={() => {
          reset();
        }}
        value={summary}
      />
      {error && (
        <div className="text-error">
          {error.message ?? 'Error updating summary.'}
        </div>
      )}
    </div>
  );
};
