import { useCreateSchemaFormContext } from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context';
import { FileUploadDragger } from '@/core/components/FileUploadDragger';
import { Form } from '@/core/components/Form';
import { useElasticConvert } from '@/core/hooks/useElasticConvert';
import { convertCsv } from '@/core/server/actions/convertCsv';
import { isJsonFile } from '@/core/server/actions/convertCsv/csvConvert.helpers';
import { RcFile, UploadChangeParam, UploadFile } from 'antd/es/upload';
import { transformDataToUploadedSchemaRow } from './SchemaUploadFileSection.helpers';

const getRcFileFromUploadInfo = (
  info: UploadChangeParam<UploadFile<RcFile>>,
): RcFile | undefined =>
  info.file?.originFileObj ?? info.fileList.at(-1)?.originFileObj;

/** A file with no columns yet, which is converting while there is no error. */
export type TUploadState = { error?: string } | null;

/** Subscribes only this subtree to `uploadType` so Tabs / uploaded table do not rerender on radio change. */
export const SchemaUploadFileSection = ({
  onStateChange,
}: {
  onStateChange?: (state: TUploadState) => void;
}) => {
  const {
    form,
    formValidation,
    handleSetUploadedSchemaColumns,
    chosenFileRef,
  } = useCreateSchemaFormContext();
  const showError = (file: Blob, message: string) => {
    if (file !== chosenFileRef.current) return;
    form.setFields([{ name: 'file', errors: [message] }]);
    handleSetUploadedSchemaColumns([]);
    onStateChange?.({ error: message });
  };

  const { mutate: convertElasticSchema } = useElasticConvert({
    onSuccess: (data, file) => {
      if (file !== chosenFileRef.current) return;
      handleSetUploadedSchemaColumns(
        transformDataToUploadedSchemaRow(data, 'elastic'),
      );
      onStateChange?.(null);
    },
    onError: (error, file) => showError(file, (error as Error).message),
  });

  const watchUploadType = Form.useWatch('uploadType', form) ?? 'csv';

  const handleFileChange = (info: UploadChangeParam<UploadFile<RcFile>>) => {
    /** Reset field error onChange */
    form.setFields([{ name: 'file', errors: [] }]);

    /** Get file from upload info */
    const file = getRcFileFromUploadInfo(info);
    chosenFileRef.current = file;
    // The previous file's columns must not be submitted with this one
    handleSetUploadedSchemaColumns([]);
    onStateChange?.(file ? {} : null);
    if (!file) return;

    /** Convert CSV */
    if (watchUploadType === 'csv') {
      void (async () => {
        try {
          const result = await convertCsv(file);
          if (!result.ok) {
            showError(file, result.message);
            return;
          }
          if (file !== chosenFileRef.current) return;
          handleSetUploadedSchemaColumns(
            transformDataToUploadedSchemaRow(result.rows, 'csv'),
          );
          onStateChange?.(null);
        } catch {
          showError(file, 'Could not convert CSV');
        }
      })();
    }

    /** Convert Elastic Index Template */
    if (watchUploadType === 'json') {
      if (!isJsonFile(file)) {
        showError(
          file,
          'Upload must be a JSON file (text/json or a .json filename).',
        );
        return;
      }

      convertElasticSchema({ file }); // Data upload happens in the mutation onSuccess
    }
  };

  return (
    <Form.Item
      name="file"
      rules={[formValidation]}
      validateTrigger="onSubmit"
      label={watchUploadType === 'csv' ? 'CSV File' : 'JSON File'}
    >
      <FileUploadDragger
        maxCount={1}
        multiple={false}
        accept={watchUploadType === 'csv' ? '.csv' : '.json'}
        onChange={handleFileChange}
      />
    </Form.Item>
  );
};
