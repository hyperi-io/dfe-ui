import { type AddSchemaTableProps } from '@/core/components/CreateSchemaForm/AddSchemaTable';
import {
  CreateSchemaFormProvider,
  useCreateSchemaFormContext,
} from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context';
import type {
  CreateSchemaFormContextValue,
  InvalidColumns,
} from '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context.d';
import { SCHEMA_FIELD_TYPES } from '@/core/components/CreateSchemaForm/fieldType.constants';
import { UploadedSchemaRow } from '@/core/components/CreateSchemaForm/types';
import { Form } from '@/core/components/Form';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { rowSchema } from '@/core/validationSchemas/CreateSchemaForm/AddSchemaTable.schema';
import { server } from '@/core/hooks/useFetchSchemaVocabulary/useFetchSchemaVocabulary.mocks';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FormRule } from 'antd';
import type { ReactNode } from 'react';
import {
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';
import { UploadedSchemaTable } from './index';

const bypassFormValidation = {
  validator: async () => Promise.resolve(),
} as FormRule;

const addSchemaTableSpy = vi.fn((props: AddSchemaTableProps) => (
  <div data-testid="add-schema-table" data-name={props.name} />
));
const realTable = vi.hoisted(() => ({
  current: null as null | ((props: AddSchemaTableProps) => ReactNode),
}));

vi.mock(
  '@/core/components/CreateSchemaForm/AddSchemaTable',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('@/core/components/CreateSchemaForm/AddSchemaTable')
      >();
    realTable.current = actual.AddSchemaTable;
    return {
      ...actual,
      AddSchemaTable: (props: AddSchemaTableProps) => addSchemaTableSpy(props),
    };
  },
);

vi.mock('@/core/components/CreateSchemaForm/InvalidColumnsTable', () => ({
  InvalidColumnsTable: () => <div data-testid="invalid-columns-table" />,
}));

let contextPatch: Partial<CreateSchemaFormContextValue> | null = null;

const useCreateSchemaFormContextActual = vi.hoisted(() => ({
  current: null as (() => CreateSchemaFormContextValue) | null,
}));

vi.mock(
  '@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('@/core/components/CreateSchemaForm/contexts/CreateSchemaForm.context')
      >();
    useCreateSchemaFormContextActual.current =
      actual.useCreateSchemaFormContext;
    return {
      ...actual,
      useCreateSchemaFormContext: () => {
        const value = useCreateSchemaFormContextActual.current!();
        return contextPatch ? { ...value, ...contextPatch } : value;
      },
    };
  },
);

const { wrapper } = buildTestWrapper().withTheme();

const validUploadedColumn: UploadedSchemaRow = {
  id: 'up-1',
  name: 'field_a',
  type: 'string',
  attribute: [],
  use_case: '',
  expr: '',
  comment: '',
  _field_type: SCHEMA_FIELD_TYPES.ELASTIC_IMPORT,
};

/** The provider's own form, connected as CreateSchemaForm connects it. */
const FormShell = () => {
  const { form } = useCreateSchemaFormContext();
  return (
    <Form form={form}>
      <UploadedSchemaTable />
    </Form>
  );
};

const renderUploadedSchemaTable = () =>
  render(
    <CreateSchemaFormProvider>
      <FormShell />
    </CreateSchemaFormProvider>,
    { wrapper },
  );

describe('UploadedSchemaTable', () => {
  const handleRemoveUploadedSchemaColumn = vi.fn();

  beforeEach(() => {
    contextPatch = {
      formValidation: bypassFormValidation,
      uploadedSchemaColumns: [validUploadedColumn],
      invalidUploadedSchemaColumns: [],
      handleRemoveUploadedSchemaColumn,
    };
    addSchemaTableSpy.mockClear();
    handleRemoveUploadedSchemaColumn.mockClear();
  });

  test('renders only the valid columns table when there are no invalid columns', () => {
    renderUploadedSchemaTable();

    expect(
      screen.queryByTestId('invalid-columns-table'),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Uploaded Columns')).not.toBeInTheDocument();
    expect(screen.getByTestId('add-schema-table')).toHaveAttribute(
      'data-name',
      'uploadedColumns',
    );
    expect(addSchemaTableSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'uploadedColumns',
        initialValues: [validUploadedColumn],
        formValidation: bypassFormValidation,
        config: {
          defaultEditFields: false,
          defaultAddColumns: false,
          defaultRemoveColumns: true,
        },
        pagination: {
          defaultPageSize: 50,
          showSizeChanger: true,
          pageSizeOptions: [10, 25, 50, 100],
        },
      }),
    );
  });

  test('renders invalid columns section and uploaded columns label when invalid columns exist', () => {
    const invalidParse = rowSchema.safeParse({
      ...validUploadedColumn,
      name: 'bad id!',
    });
    if (invalidParse.success) {
      throw new Error('expected invalid row');
    }

    contextPatch = {
      ...contextPatch,
      invalidUploadedSchemaColumns: [
        {
          success: false,
          error: invalidParse.error,
          data: validUploadedColumn,
        },
      ] as InvalidColumns[],
    };

    renderUploadedSchemaTable();

    expect(screen.getByTestId('invalid-columns-table')).toBeInTheDocument();
    expect(screen.getByText('Uploaded Columns')).toBeInTheDocument();
    expect(screen.getByTestId('add-schema-table')).toBeInTheDocument();
  });

  test('empties the rows when a search matches no column', async () => {
    const Real = realTable.current!;
    const standIn = addSchemaTableSpy.getMockImplementation()!;
    addSchemaTableSpy.mockImplementation((props) => <Real {...props} />);
    onTestFinished(() => void addSchemaTableSpy.mockImplementation(standIn));
    server.listen({ onUnhandledRequest: 'error' });
    const user = userEvent.setup();
    render(
      <CreateSchemaFormProvider>
        <FormShell />
      </CreateSchemaFormProvider>,
      { wrapper: buildTestWrapper().withTheme().withReactQuery().wrapper },
    );
    expect(await screen.findByText('field_a')).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Search'), 'zzz');

    await waitFor(() => expect(screen.queryByText('field_a')).toBeNull());
    server.close();
  });

  test('forwards string row ids to handleRemoveUploadedSchemaColumn', () => {
    renderUploadedSchemaTable();

    const { onRemoveRow } = addSchemaTableSpy.mock.calls[0][0];
    onRemoveRow?.({ id: 'row-abc' });

    expect(handleRemoveUploadedSchemaColumn).toHaveBeenCalledWith('row-abc');
  });

  test('passes undefined when remove row id is not a string', () => {
    renderUploadedSchemaTable();

    const { onRemoveRow } = addSchemaTableSpy.mock.calls[0][0];

    // @ts-expect-error - test data
    onRemoveRow?.({ id: 42 });
    onRemoveRow?.({ id: undefined });
    onRemoveRow?.({});

    expect(handleRemoveUploadedSchemaColumn).toHaveBeenCalledWith(undefined);
    expect(handleRemoveUploadedSchemaColumn).toHaveBeenCalledTimes(3);
  });
});
