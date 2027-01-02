import { AddSchemaTable } from '@/core/components/CreateSchemaForm/AddSchemaTable';
import { useCreateSchemaFormContext } from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context';
import { UploadedSchemaTable } from '@/core/components/CreateSchemaForm/UploadedSchemaTable';
import { Form } from '@/core/components/Form';
import { TabLabel } from '@/core/components/TabLabel';
import { cn } from '@/core/utils/style';
import { CreateSchemaFormData } from '@/core/validationSchemas/CreateSchemaForm/CreateSchemaForm.schema';
import { IconChevronDown, IconChevronUp } from '@repo/dfe-icons';
import { Alert, Radio, Spin, Tabs } from 'antd';
import { useState } from 'react';
import {
  SchemaUploadFileSection,
  TUploadState,
} from './SchemaUploadFileSection';

export const SchemaUploadCollapse = ({
  disabledFields,
  hideFields,
  config,
}: {
  config?: {
    uploadedTab: {
      tabTitle: string;
      tableTitle: string;
    };
  };
  disabledFields?: {
    [key in keyof CreateSchemaFormData]?: boolean;
  };
  hideFields?: {
    uploadSchemaInput?: boolean;
  };
}) => {
  const {
    form,
    formValidation,
    uploadedSchemaColumns,
    invalidUploadedSchemaColumns,
    validationErrors,
    chosenFileRef,
    handleSetUploadedSchemaColumns,
  } = useCreateSchemaFormContext();
  const hasUploadedSchema =
    uploadedSchemaColumns.length > 0 || invalidUploadedSchemaColumns.length > 0;

  const uploadType = form.getFieldValue('uploadType');
  const tableTitle =
    uploadType === 'csv'
      ? 'CSV Imports'
      : uploadType === 'json'
        ? 'Elastic Index Template Imports'
        : undefined;

  const [activeKey, setActiveKey] = useState<
    'uploadedColumns' | 'schemaColumns'
  >(hasUploadedSchema ? 'uploadedColumns' : 'schemaColumns');

  const [showFileUpload, setShowFileUpload] = useState(true);
  const [upload, setUpload] = useState<TUploadState>(null);
  const hasUploadTab = hasUploadedSchema || !!upload;

  const handleUploadState = (state: TUploadState) => {
    setUpload(state);
    if (state) setActiveKey('uploadedColumns');
  };

  /** A file chosen for one schema type is no file of the other. */
  const clearUpload = () => {
    if (!chosenFileRef.current) return;
    chosenFileRef.current = undefined;
    form.resetFields(['file']);
    handleSetUploadedSchemaColumns([]);
    setUpload(null);
  };

  return (
    <>
      {!hideFields?.uploadSchemaInput && (
        <div className="relative w-full">
          <button
            type="button"
            className="absolute top-0 right-0 z-2 cursor-pointer p-1"
            onClick={() => setShowFileUpload(!showFileUpload)}
          >
            {showFileUpload ? <IconChevronUp /> : <IconChevronDown />}
          </button>

          <button
            type="button"
            className={cn(
              'cursor-pointer border-b border-foreground/10 dark:border-dark-foreground/10 w-full text-left pb-2',
              showFileUpload && 'border-b-0 pb-0',
            )}
            onClick={() => setShowFileUpload(true)}
          >
            <p>Upload from file</p>
          </button>

          {showFileUpload && (
            <div className="flex flex-col gap-y-2">
              <Form.Item name="uploadType" initialValue="csv">
                <Radio.Group
                  className="flex flex-row w-full mt-3"
                  disabled={disabledFields?.uploadType}
                  onChange={clearUpload}
                >
                  <Radio.Button value="csv" className="w-1/2 text-center">
                    DFE CSV
                  </Radio.Button>
                  <Radio.Button value="json" className="w-1/2 text-center">
                    ELASTIC INDEX TEMPLATE
                  </Radio.Button>
                </Radio.Group>
              </Form.Item>

              <SchemaUploadFileSection onStateChange={handleUploadState} />
            </div>
          )}
        </div>
      )}

      <Tabs
        destroyOnHidden={false}
        activeKey={hasUploadTab ? activeKey : 'schemaColumns'}
        onChange={(key) => {
          setActiveKey(key as 'uploadedColumns' | 'schemaColumns');
        }}
        items={[
          ...(hasUploadTab
            ? [
                {
                  key: 'uploadedColumns',
                  label: (
                    <TabLabel
                      label={
                        config?.uploadedTab?.tabTitle ?? 'Uploaded Columns'
                      }
                      validationErrors={validationErrors.uploadedColumns ?? []}
                    />
                  ),
                  forceRender: true,
                  children: !upload ? (
                    <UploadedSchemaTable
                      title={config?.uploadedTab?.tableTitle ?? tableTitle}
                    />
                  ) : upload.error ? (
                    <Alert type="error" showIcon title={upload.error} />
                  ) : (
                    <div role="status" className="flex items-center gap-2">
                      <Spin size="small" /> Converting the file...
                    </div>
                  ),
                },
              ]
            : []),
          {
            key: 'schemaColumns',
            label: (
              <TabLabel
                label={
                  hasUploadedSchema ? (
                    'Additional Columns'
                  ) : (
                    <p>Schema Columns (required)</p>
                  )
                }
                validationErrors={validationErrors.schemaColumns ?? []}
              />
            ),
            forceRender: true,
            children: (
              <AddSchemaTable
                key="schemaColumns"
                name="schemaColumns"
                requireAtLeastOneRow={!hasUploadedSchema}
                formValidation={formValidation}
              />
            ),
          },
        ]}
      />
    </>
  );
};
