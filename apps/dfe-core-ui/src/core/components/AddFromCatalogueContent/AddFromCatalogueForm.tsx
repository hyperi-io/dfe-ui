import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { Form } from '@/core/components/Form';
import { NotificationCard } from '@/core/components/NotificationCard';
import { Table } from '@/core/components/Table';
import { InlineEditInput } from '@/core/components/Table/InlineEditInput';
import { InlineEditSelect } from '@/core/components/Table/InlineEditSelect';
import { TransportSelect } from '@/core/components/TransportSelect';
import { useFetchDeployment } from '@/core/hooks/useFetchDeployment';
import { TSourceCatalogueIntake } from '@/core/hooks/useFetchInfiniteSourceCatalogues/types';
import { useFetchReservedSourceNames } from '@/core/hooks/useFetchReservedSourceNames';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import {
  reservedSourceNameRule,
  sourceNameValidator,
} from '@/core/validationSchemas/source.validation';
import { IconChevronLeft, IconTrash } from '@repo/dfe-icons';
import { Button, FormProps } from 'antd';
import type { FormListFieldData } from 'antd/es/form';
import { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import z from 'zod';
import {
  INTAKE_OPTIONS,
  intakeLabel,
  intakeOptionsFor,
  intakesWhenUnpicked,
  unpickedIntakeLabel,
} from './constants';

const formSchema = z.object({
  entry: z.string().min(1),
  name: sourceNameValidator,
  // Any name the engine listed, including one newer than the console's labels.
  intake: z
    .custom<TSourceCatalogueIntake>(
      (value) => typeof value === 'string' && value !== '',
      'Select an intake',
    )
    .optional(),
  // Omitted, the engine applies the deployment's default.
  transport: z.enum(['bus', 'direct']).optional(),
  archive: z.boolean(),
});

/** `intakes` and `intakeOptions` supply the intake select's options and aren't request fields. */
export type AddFromCatalogueFormValues = z.infer<typeof formSchema> & {
  intakes?: string[] | null;
  intakeOptions?: string[] | null;
};

/** The list the field rules check, so an issue path is `entries`, the row, then the cell. */
const storeSchema = z.object({
  entries: z.array(formSchema),
});

type AddFromCatalogueFormStore = z.infer<typeof storeSchema>;

/** Cells a person can change. The catalogue entry stays a label. */
const EDITABLE_FIELDS = ['name', 'intake', 'transport'] as const;
type EditableField = (typeof EDITABLE_FIELDS)[number];

const isEditableField = (field: PropertyKey): field is EditableField =>
  typeof field === 'string' &&
  (EDITABLE_FIELDS as readonly string[]).includes(field);

/** The editable cells a row's schema issues land on, the ones the table opens. */
const editableIssues = (
  result: ReturnType<typeof formSchema.safeParse>,
): EditableField[] => {
  if (result.success) return [];
  const fields = new Set<EditableField>();
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (field !== undefined && isEditableField(field)) fields.add(field);
  }
  return [...fields];
};

interface AddFromCatalogueFormProps extends Omit<
  FormProps<AddFromCatalogueFormStore>,
  'initialValues' | 'onFinish'
> {
  onCancel?: () => void;
  initialValues: AddFromCatalogueFormValues[];
  onFinish?: (entries: AddFromCatalogueFormValues[]) => void;
  onSelectedEntriesChange?: (entries: AddFromCatalogueFormValues[]) => void;
  error?: Error | null;
  isPending?: boolean;
}

export const AddFromCatalogueForm = ({
  initialValues,
  onCancel,
  onFinish,
  onSelectedEntriesChange,
  error,
  isPending,
  ...props
}: AddFromCatalogueFormProps) => {
  const { componentHeight } = useSetComponentHeight({ offset: 300 });

  const [form] = Form.useForm<AddFromCatalogueFormStore>();
  const formValidation = useAntdZodResolver(storeSchema);
  const [editingFields, setEditingFields] = useState<EditableField[][]>([]);

  const { data: { transports: { available = [] } = {} } = {} } =
    useFetchDeployment();
  const { data: reservedNames } = useFetchReservedSourceNames();

  const fieldEditing = (rowIndex: number, field: EditableField) =>
    editingFields[rowIndex]?.includes(field) ?? false;

  /**
   * Archive and the intake list are not cells, so a submit value is laid over
   * the row that was selected before the schema sees it.
   */
  const rowsForParse = (
    submitted: Partial<AddFromCatalogueFormValues>[] | undefined,
  ) =>
    (submitted ?? []).map((entry, index) => ({
      ...initialValues[index],
      ...entry,
    }));

  const rejectInvalidRows = (
    submitted: Partial<AddFromCatalogueFormValues>[] | undefined,
  ) => {
    const results = rowsForParse(submitted).map((entry) =>
      formSchema.safeParse(entry),
    );
    const parsed: AddFromCatalogueFormValues[] = [];
    for (const result of results) {
      if (!result.success) {
        setEditingFields(results.map(editableIssues));
        void form.validateFields().catch(() => undefined);
        return null;
      }
      parsed.push(result.data);
    }
    return parsed;
  };

  const handleFinish = (values: AddFromCatalogueFormStore) => {
    const parsed = rejectInvalidRows(values.entries);
    if (!parsed) return;
    onFinish?.(parsed);
  };

  const handleCancel = () => {
    // The picker unmounts this form, so the selection keeps what was typed.
    onSelectedEntriesChange?.(
      rowsForParse(
        form.getFieldsValue(true).entries,
      ) as AddFromCatalogueFormValues[],
    );
    onCancel?.();
  };

  return (
    <Form
      {...props}
      disabled={isPending}
      className="flex flex-col gap-2"
      form={form}
      onFinish={handleFinish}
      onFinishFailed={() => {
        rejectInvalidRows(form.getFieldsValue(true).entries);
      }}
      initialValues={{ entries: initialValues }}
    >
      <NotificationCard
        type="info"
        title={
          <span className="flex items-center gap-2">
            <Button
              className="p-0"
              icon={<IconChevronLeft />}
              onClick={handleCancel}
              type="text"
            >
              Back
            </Button>
            {initialValues?.length ?? 0} entries selected
          </span>
        }
        action={
          <Button type="primary" htmlType="submit" loading={isPending}>
            Upload Catalogues
          </Button>
        }
      />

      {error && <ApiErrorNotification error={error} />}

      <Form.List name="entries">
        {(fields, { remove }) => {
          const columns: ColumnsType<FormListFieldData> = [
            {
              key: 'action',
              width: 40,
              render: (_value, record) => {
                const { key: _rowKey, name: rowIndex } = record;
                return (
                  <Button
                    icon={<IconTrash />}
                    aria-label={`Remove ${initialValues[rowIndex].entry}`}
                    shape="circle"
                    size="small"
                    onClick={() => {
                      const kept = rowsForParse(
                        form.getFieldsValue(true).entries,
                      ).filter((_, index) => index !== rowIndex);
                      remove(rowIndex);
                      setEditingFields((rows) =>
                        rows.filter((_, index) => index !== rowIndex),
                      );
                      onSelectedEntriesChange?.(
                        kept as AddFromCatalogueFormValues[],
                      );
                    }}
                  />
                );
              },
            },
            {
              title: 'Catalogue Entry',
              key: 'entry',
              render: (_value, record) => {
                const { key: _rowKey, name: rowIndex, ...restField } = record;
                return (
                  <Form.Item {...restField} name={[rowIndex, 'entry']}>
                    <InlineEditInput editable={false} defaultEditing={false} />
                  </Form.Item>
                );
              },
            },
            {
              title: 'Source Name',
              dataIndex: 'name',
              key: 'name',
              width: '30%',
              render: (_value, record) => {
                const { key: _rowKey, name: rowIndex, ...restField } = record;
                return (
                  <Form.Item
                    {...restField}
                    name={[rowIndex, 'name']}
                    // Stops at the format rule, so a name the engine could never
                    // take is not also called reserved.
                    validateFirst
                    rules={[
                      formValidation,
                      reservedSourceNameRule(reservedNames),
                    ]}
                    className=""
                  >
                    <InlineEditInput
                      key={fieldEditing(rowIndex, 'name') ? 'editing' : 'view'}
                      acceptOnChange
                      allowClear={false}
                      className="max-w-48"
                      defaultEditing={fieldEditing(rowIndex, 'name')}
                    />
                  </Form.Item>
                );
              },
            },
            {
              title: 'Intake',
              key: 'intake',
              render: (_value, record) => {
                const { key: _rowKey, name: rowIndex, ...restField } = record;

                const offered = initialValues[rowIndex]?.intakeOptions;
                const intakeOptions = offered
                  ? intakeOptionsFor(offered)
                  : INTAKE_OPTIONS;
                const listed = initialValues[rowIndex]?.intakes ?? offered;
                const unpicked = unpickedIntakeLabel(listed ?? []);
                // Not clearable where naming none would take an intake the engine refuses.
                const clearable =
                  !listed ||
                  (listed.length > 1 &&
                    intakesWhenUnpicked(listed).every(
                      (intake) => !offered || offered.includes(intake),
                    ));
                return (
                  <Form.Item
                    {...restField}
                    name={[rowIndex, 'intake']}
                    rules={[formValidation]}
                  >
                    <InlineEditSelect
                      key={
                        fieldEditing(rowIndex, 'intake') ? 'editing' : 'view'
                      }
                      defaultEditing={fieldEditing(rowIndex, 'intake')}
                      options={intakeOptions}
                      acceptOnChange
                      allowClear={clearable}
                      // One known intake beside an unknown one is still a choice: picking none takes both.
                      editable={
                        intakeOptions.length > 0 &&
                        (offered ?? intakeOptions).length > 1
                      }
                      placeholder={unpicked}
                      popupMatchSelectWidth={false}
                      renderLabel={(intake?: string) =>
                        intake ? intakeLabel(intake) : unpicked
                      }
                    />
                  </Form.Item>
                );
              },
            },
            {
              title: 'Transport',
              dataIndex: 'transport',
              key: 'transport',
              render: (_value, record) => {
                const { key: _rowKey, name: rowIndex, ...restField } = record;

                return (
                  <Form.Item
                    {...restField}
                    name={[rowIndex, 'transport']}
                    rules={[formValidation]}
                  >
                    <InlineEditSelect
                      acceptOnChange
                      key={
                        fieldEditing(rowIndex, 'transport') ? 'editing' : 'view'
                      }
                      defaultEditing={fieldEditing(rowIndex, 'transport')}
                      editable={available.length > 1}
                      component={TransportSelect}
                      renderLabel={(transport) =>
                        transport ?? 'Deployment default'
                      }
                    />
                  </Form.Item>
                );
              },
            },
          ];
          return (
            <Table
              scroll={{ y: componentHeight, x: 'max-content' }}
              locale={{
                emptyText: (
                  <NotificationCard
                    type="default"
                    title="No entries selected."
                  />
                ),
              }}
              // The field's own key: its name is the row's position, which a removal shifts.
              rowKey="key"
              columns={columns}
              dataSource={fields}
            />
          );
        }}
      </Form.List>
    </Form>
  );
};
