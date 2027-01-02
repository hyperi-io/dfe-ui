import type { RowSchema } from '@/core/components/CreateSchemaForm/AddSchemaTable';
import type { UploadedSchemaRow } from '@/core/components/CreateSchemaForm/types';
import type {
  CreateSchemaFormData,
  SchemaFormValidationErrors,
} from '@/core/validationSchemas/CreateSchemaForm/CreateSchemaForm.schema';
import type { FormInstance, FormRule } from 'antd';
import type { RcFile } from 'antd/es/upload';
import type { RefObject } from 'react';
import z from 'zod';

export type UploadInvalidSyncState = {
  initialInvalidIds: Set<string>;
  invalidSectionActive: boolean;
};

export interface CreateSchemaFormContextValue {
  form: FormInstance<CreateSchemaFormData>;
  /** The upload last chosen, which outlives the upload panel. */
  chosenFileRef: RefObject<RcFile | undefined>;
  uploadedSchemaColumns: UploadedSchemaRow[];
  handleSetUploadedSchemaColumns: (columns: UploadedSchemaRow[]) => void;
  invalidUploadedSchemaColumns: InvalidColumns[];
  schemaColumns: RowSchema[];
  handleSetSchemaColumns: (columns: RowSchema[]) => void;
  handleUpdateSchemaColumns: (
    changedValues: unknown,
    allValues: CreateSchemaFormData,
  ) => void;
  handleFormValuesChange: (
    changedValues: unknown,
    allValues: CreateSchemaFormData,
  ) => void;
  formValidation: FormRule;
  handleUpdateInvalidUploadedSchemaColumn: (column: RowSchema) => void;
  handleUpdateUploadedSchemaColumns: (changedValues: unknown) => void;
  handleRemoveUploadedSchemaColumn: (columnId: string | undefined) => void;
  validationErrors: SchemaFormValidationErrors;
  changedValuesTriggerInvalidTabErrors: (changedValues: unknown) => boolean;
  recomputeValidationErrors: () => void;
  handleValidate: () => void;
  /** Re-run list row rules only (uploaded / invalid / schema column tables), not schema-details fields. */
  handleValidateColumnListsOnly: () => void;
}

export type InvalidColumns<T extends UploadedSchemaRow = UploadedSchemaRow> = {
  success: boolean;
  error: z.ZodError<RowSchema>;
  data: T;
};
