import { useCreateSchemaFormContext } from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context';
import { FileUploadDragger } from '@/core/components/FileUploadDragger';
import { Form } from '@/core/components/Form';
import { useElasticConvert } from '@/core/hooks/useElasticConvert';
import { convertCsv } from '@/core/server/actions/convertCsv';
import { isJsonFile } from '@/core/server/actions/convertCsv/csvConvert.helpers';
import { RcFile, UploadChangeParam, UploadFile } from 'antd/es/upload';
import { useRef } from 'react';
import { transformDataToUploadedSchemaRow } from './SchemaUploadFileSection.helpers';

const getRcFileFromUploadInfo = (
  info: UploadChangeParam<UploadFile<RcFile>>,
): RcFile | undefined =>
  info.file?.originFileObj ?? info.fileList.at(-1)?.originFileObj;

/** Subscribes only this subtree to `uploadType` so Tabs / uploaded table do not rerender on radio change. */
export const SchemaUploadFileSection = ({
  onUpload,
}: {
  onUpload?: () => void;
}) => {
  const { form, formValidation, handleSetUploadedSchemaColumns } =
    useCreateSchemaFormContext();
  // A conversion that ends after a newer choice must not replace it
  const chosenFile = useRef<RcFile>(undefined);
  const { mutate: convertElasticSchema } = useElasticConvert({
    onSuccess: (data, file) => {
      if (file !== chosenFile.current) return;
      handleSetUploadedSchemaColumns(
        transformDataToUploadedSchemaRow(data, 'elastic'),
      );
    },
    onError: (error, file) => {
      if (file !== chosenFile.current) return;
      form.setFields([{ name: 'file', errors: [(error as Error).message] }]);
      handleSetUploadedSchemaColumns([]);
    },
  });

  const watchUploadType = Form.useWatch('uploadType', form) ?? 'csv';

  const handleFileChange = (info: UploadChangeParam<UploadFile<RcFile>>) => {
    /** Reset field error onChange */
    form.setFields([{ name: 'file', errors: [] }]);

    /** Get file from upload info */
    const file = getRcFileFromUploadInfo(info);
    chosenFile.current = file;
    if (!file) {
      handleSetUploadedSchemaColumns([]);
      return;
    }

    /** Convert CSV */
    if (watchUploadType === 'csv') {
      void (async () => {
        const showError = (message: string) => {
          if (file !== chosenFile.current) return;
          form.setFields([{ name: 'file', errors: [message] }]);
          handleSetUploadedSchemaColumns([]);
        };
        try {
          const result = await convertCsv(file);
          if (!result.ok) {
            showError(result.message);
            return;
          }
          if (file !== chosenFile.current) return;
          handleSetUploadedSchemaColumns(
            transformDataToUploadedSchemaRow(result.rows, 'csv'),
          );
        } catch {
          showError('Could not convert CSV');
        }
      })();
    }

    /** Convert Elastic Index Template */
    if (watchUploadType === 'json') {
      if (!isJsonFile(file)) {
        form.setFields([
          {
            name: 'file',
            errors: [
              'Upload must be a JSON file (text/json or a .json filename).',
            ],
          },
        ]);
        handleSetUploadedSchemaColumns([]);
        return;
      }

      convertElasticSchema({ file }); // Data upload happens in the mutation onSuccess
    }

    onUpload?.();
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
