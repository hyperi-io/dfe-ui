import { NotificationCard } from '@/core/components/NotificationCard';
import { ReadErrorNotice } from '@/Sources/components/ReadErrorNotice';
import { TCreateSchemaResponse } from '@/core/hooks/useCreateSchema/types';
import { cn } from '@/core/utils/style';
import { TJsonPathsResponse } from '@/Sources/hooks/useFetchJsonPaths/types';
import { Spin } from 'antd';
import { useState } from 'react';
import { CreateSchema } from './CreateSchema';
import { DiscoverPaths } from './DiscoverPaths';

export const DiscoverPromoteStep = ({
  className,
  jsonPaths,
  onSuccess,
  isCreatedSchema,
}: {
  className?: string;
  jsonPaths: {
    data: TJsonPathsResponse | undefined;
    isLoading: boolean;
    error: Error | null;
    refetch: () => unknown;
  };
  onSuccess?: (schema: TCreateSchemaResponse) => void;
  isCreatedSchema: boolean;
}) => {
  const [isCreatingSchema, setIsCreatingSchema] = useState(false);

  if (jsonPaths.isLoading) {
    return (
      <>
        <Spin /> <p className="sr-only">Loading JSON paths</p>
      </>
    );
  }

  if (jsonPaths.error && !jsonPaths.data) {
    return (
      <NotificationCard description={jsonPaths.error?.message} type="error" />
    );
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {jsonPaths.error && (
        <ReadErrorNotice
          title="Could not refresh the JSON paths"
          error={jsonPaths.error}
          onRetry={() => void jsonPaths.refetch()}
        />
      )}
      {/* The form takes the paths as they are when it opens. */}
      {isCreatingSchema ? (
        <CreateSchema jsonPaths={jsonPaths} onSuccess={onSuccess} />
      ) : (
        <DiscoverPaths
          jsonPaths={jsonPaths}
          isCreatedSchema={isCreatedSchema}
          onClick={{
            createSchema: () => setIsCreatingSchema(true),
          }}
        />
      )}
    </div>
  );
};
