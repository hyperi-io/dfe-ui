import { Form } from '@/core/components/Form';
import { NotificationCard } from '@/core/components/NotificationCard';
import { MetaSchemaSelectCreate } from '@/Sources/components/CreateUpdateSourceForm/SchemaConfigTabContent/MetaSchemaSelectCreate';
import { ReadErrorNotice } from '@/Sources/components/ReadErrorNotice';
import { usePromoteRowsContext } from '@/Sources/components/ViewSourceTabs/contexts/PromoteRows.context';
import { JsonPromoteColumnsTable } from '@/Sources/components/ViewSourceTabs/SampleEventsTabContent/DiscoverJsonPathsDrawer/JsonPromoteColumnsTable';
import { useSourceDetailsContext } from '@/Sources/contexts/SourceDetailsContext';
import { useFetchJsonPaths } from '@/Sources/hooks/useFetchJsonPaths';
import { TJsonPathsResponse } from '@/Sources/hooks/useFetchJsonPaths/types';
import { usePromoteFields } from '@/Sources/hooks/usePromoteFields';
import { TPromoteFieldResponse } from '@/Sources/hooks/usePromoteFields/types';
import { isMatchNotSampleable } from '@/Sources/utils/ingestErrors';
import { Button, Spin } from 'antd';
import { useEffect, useMemo } from 'react';

export const DiscoverJsonPathsDetails = ({
  selectedSourceName,
  selectedSourceVersion,
  onSuccess,
  onDataLoad,
  onSchemaChange,
}: {
  selectedSourceName: string;
  selectedSourceVersion: string;
  onSuccess: (response: TPromoteFieldResponse, schemaPath: string) => void;
  onDataLoad: (response: TJsonPathsResponse) => void;
  onSchemaChange?: (schemaPath: string) => void;
}) => {
  const { fieldsToPromote: fieldsToPromoteSet } = usePromoteRowsContext();
  const fieldsToPromote = Array.from(fieldsToPromoteSet);
  const { isMetaSchemaDefined } = useSourceDetailsContext();
  const [form] = Form.useForm<{ schema_path: string }>();
  const {
    mutate: promoteFieldsMutation,
    isPending: isPromotingFields,
    error: errorPromotingFields,
  } = usePromoteFields({
    source_name: selectedSourceName,
    source_version: selectedSourceVersion,
  });

  const {
    data: jsonPaths,
    isLoading: isLoadingJsonPaths,
    error: errorJsonPaths,
    refetch: refetchJsonPaths,
  } = useFetchJsonPaths({
    source_name: selectedSourceName,
    version: selectedSourceVersion,
    paths: fieldsToPromote.join(','),
  });

  useEffect(() => {
    if (jsonPaths) {
      onDataLoad(jsonPaths);
    }
  }, [jsonPaths, onDataLoad]);

  const tableValues = useMemo(
    () =>
      jsonPaths?.paths.map((path) => ({
        id: path.path,
        ...path.column,
        main_action: { ...path, column: undefined },
      })) ?? [],
    [jsonPaths],
  );

  if (isLoadingJsonPaths) {
    return (
      <>
        <Spin /> <p className="sr-only">Loading JSON paths</p>
      </>
    );
  }

  if (errorJsonPaths && !jsonPaths) {
    return (
      <NotificationCard
        description={errorJsonPaths.message}
        type={isMatchNotSampleable(errorJsonPaths) ? 'info' : 'error'}
      />
    );
  }

  const handleTestPromoteSubmit = () => {
    void form.validateFields().then(
      (values) => {
        const schemaPath = values.schema_path ?? '';
        promoteFieldsMutation(
          {
            json_path: fieldsToPromote,
            dry_run: true,
            atomic: false,
            schema_path: schemaPath,
          },
          { onSuccess: (response) => onSuccess(response, schemaPath) },
        );
      },
      // The form shows the rule that failed beside its field.
      () => undefined,
    );
  };

  return (
    <div className="flex flex-col gap-y-4">
      {errorJsonPaths && (
        <ReadErrorNotice
          title="Could not refresh the JSON paths"
          error={errorJsonPaths}
          onRetry={() => void refetchJsonPaths()}
        />
      )}
      {!isMetaSchemaDefined && (
        <NotificationCard
          title="No schema defined for this source"
          description="There is no schema defined for this source. Select a schema to extend to promote fields."
          type="action"
          action={
            <Form form={form} disabled={isPromotingFields}>
              <Form.Item
                name="schema_path"
                className="w-full flex items-center justify-center h-full"
                rules={[{ required: true, message: 'Please select a schema' }]}
              >
                <MetaSchemaSelectCreate
                  onChange={(value) => onSchemaChange?.(value ?? '')}
                />
              </Form.Item>
            </Form>
          }
        />
      )}

      <JsonPromoteColumnsTable
        title={
          tableValues.length > 0 ? (
            <>
              {tableValues.length} field{tableValues.length > 1 ? 's' : ''}{' '}
              selected to be promoted
            </>
          ) : (
            <>No JSON paths loaded</>
          )
        }
        tableValues={tableValues}
      />

      {errorPromotingFields && (
        <NotificationCard
          description={errorPromotingFields.message}
          type="error"
        />
      )}
      <Button
        className="ml-auto"
        type="primary"
        loading={isPromotingFields}
        disabled={!!errorJsonPaths}
        onClick={handleTestPromoteSubmit}
      >
        Test Promote
      </Button>
    </div>
  );
};
