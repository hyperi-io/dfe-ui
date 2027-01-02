import {
  isBlankSchemaListRow,
  RowSchema,
} from '@/core/components/CreateSchemaForm/AddSchemaTable';
import { listItemFromPartial } from '@/core/components/CreateSchemaForm/AddSchemaTable/AddSchemaTable.helpers';
import { SCHEMA_FIELD_TYPES } from '@/core/components/CreateSchemaForm/fieldType.constants';
import { UploadedSchemaRow } from '@/core/components/CreateSchemaForm/types';
import { Form } from '@/core/components/Form';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { rowSchema } from '@/core/validationSchemas/CreateSchemaForm/AddSchemaTable.schema';
import type { RcFile } from 'antd/es/upload';
import {
  formSchema,
  SchemaFormValidationErrors,
  type CreateSchemaFormData,
} from '@/core/validationSchemas/CreateSchemaForm/CreateSchemaForm.schema';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  type CreateSchemaFormContextValue,
  type InvalidColumns,
} from './CreateSchemaForm.context.d';
import {
  allColumnTabListValidatePaths,
  changedValuesMayAffectTabLists,
  createEmptyValidationErrors,
  indicesOfUserEditedListRows,
  mergeImportInvalidIntoUploadedTab,
  transformFieldErrorsToTabErrors,
  UPLOADED_ROW_FIELD_KEYS,
  uploadedAndInvalidColumnListValidatePaths,
  withUserDefinedFieldTypeOnEditedRows,
  type ColumnListFormKey,
} from './CreateSchemaForm.context.helpers';

const CreateSchemaUploadContext =
  createContext<CreateSchemaFormContextValue | null>(null);

const invalidUploadedFromColumns = (
  columns: UploadedSchemaRow[],
): InvalidColumns[] =>
  columns
    .map((value) => {
      const validationResult = rowSchema.safeParse(value);
      if (!validationResult.success) {
        return { ...validationResult, data: value };
      }
      return validationResult;
    })
    .filter((value) => !value.success) as InvalidColumns[];

export const CreateSchemaFormProvider = ({
  children,
  testValue: testValueProp,
  initialValues: initialValuesProp,
}: {
  children: ReactNode;
  testValue?: Partial<CreateSchemaFormContextValue>;
  initialValues?: Partial<CreateSchemaFormData>;
}) => {
  const [form] = Form.useForm<CreateSchemaFormData>();
  const formValidation = useAntdZodResolver<CreateSchemaFormData>(formSchema);

  const [schemaColumns, setSchemaColumns] = useState<RowSchema[]>(
    () => initialValuesProp?.schemaColumns ?? [],
  );
  const [uploadedSchemaColumns, setUploadedSchemaColumns] = useState<
    UploadedSchemaRow[]
  >(() => initialValuesProp?.uploadedColumns ?? []);
  const [invalidUploadedSchemaColumns, setInvalidUploadedSchemaColumns] =
    useState<InvalidColumns[]>(() =>
      invalidUploadedFromColumns(initialValuesProp?.uploadedColumns ?? []),
    );

  const [validationErrors, setValidationErrors] =
    useState<SchemaFormValidationErrors>(() => createEmptyValidationErrors());

  /** Latest columns for synchronous promotion writes (invalidate form + uploaded form fields together). */
  const uploadedSchemaColumnsRef = useRef(uploadedSchemaColumns);
  const invalidUploadedSchemaColumnsRef = useRef(invalidUploadedSchemaColumns);
  const prevSchemaColumnsLengthRef = useRef(0);
  const chosenFileRef = useRef<RcFile>(undefined);

  useLayoutEffect(() => {
    uploadedSchemaColumnsRef.current = uploadedSchemaColumns;
    invalidUploadedSchemaColumnsRef.current = invalidUploadedSchemaColumns;
  }, [uploadedSchemaColumns, invalidUploadedSchemaColumns]);

  useLayoutEffect(() => {
    const cols = form.getFieldValue('schemaColumns');
    prevSchemaColumnsLengthRef.current = Array.isArray(cols) ? cols.length : 0;
  }, [form]);

  const recomputeValidationErrors = useCallback(() => {
    const base = transformFieldErrorsToTabErrors(form.getFieldsError());
    setValidationErrors(
      mergeImportInvalidIntoUploadedTab(
        base,
        invalidUploadedSchemaColumnsRef.current,
      ),
    );
  }, [form]);

  /**
   * @param nameList `undefined` — validate entire form; `[]` — skip `validateFields`, only merge tab errors; non-empty — partial.
   */
  const __internal_collectTabErrorsAfterValidate = useCallback(
    async (
      nameList?: (string | number)[][],
    ): Promise<SchemaFormValidationErrors> => {
      try {
        if (nameList === undefined) {
          await form.validateFields();
        } else if (nameList.length > 0) {
          await form.validateFields(nameList);
        }
      } catch {
        /* rejected when rules fail — errors remain on fields */
      }
      const base = transformFieldErrorsToTabErrors(form.getFieldsError());
      return mergeImportInvalidIntoUploadedTab(
        base,
        invalidUploadedSchemaColumnsRef.current,
      );
    },
    [form],
  );

  /**
   * Tables sync uploaded rows into the form store in child `useLayoutEffect`.
   * Parent layout runs after children, then we validate so nested list rules run
   * and tab errors update (reading `getFieldsError()` during render does not).
   */
  useLayoutEffect(() => {
    if (
      uploadedSchemaColumns.length === 0 &&
      invalidUploadedSchemaColumns.length === 0
    ) {
      return;
    }

    const columnListPaths = uploadedAndInvalidColumnListValidatePaths(
      uploadedSchemaColumns.length,
      invalidUploadedSchemaColumns.length,
    );

    let cancelled = false;
    queueMicrotask(() => {
      void __internal_collectTabErrorsAfterValidate(columnListPaths).then(
        (next) => {
          if (!cancelled) {
            setValidationErrors(next);
          }
        },
      );
    });

    return () => {
      cancelled = true;
    };
  }, [
    __internal_collectTabErrorsAfterValidate,
    uploadedSchemaColumns,
    invalidUploadedSchemaColumns,
  ]);

  const changedValuesTriggerInvalidTabErrors = useCallback(
    (changedValues: unknown) => {
      return changedValuesMayAffectTabLists(changedValues);
    },
    [],
  );

  const handleSetSchemaColumns = useCallback(
    (columns: RowSchema[]) => {
      setSchemaColumns(columns);
      form.setFieldsValue({
        schemaColumns: columns.map((c) => listItemFromPartial(c)),
      });
    },
    [form],
  );

  const handleUpdateSchemaColumns = useCallback(
    (changedValues: unknown, allValues: CreateSchemaFormData) => {
      if (!changedValuesMayAffectTabLists(changedValues)) {
        return;
      }
      const cols = allValues.schemaColumns;
      setSchemaColumns(Array.isArray(cols) ? cols : []);
    },
    [],
  );

  const handleSetUploadedSchemaColumns = useCallback(
    (columns: UploadedSchemaRow[]) => {
      const invalidData = invalidUploadedFromColumns(columns);

      setUploadedSchemaColumns(columns);
      setInvalidUploadedSchemaColumns(invalidData);
    },
    [],
  );

  useLayoutEffect(() => {
    if (!initialValuesProp) return;

    const {
      schemaColumns: initialSchemaColumns,
      uploadedColumns: initialUploadedColumns,
      ...formFields
    } = initialValuesProp;

    if (Object.keys(formFields).length > 0) {
      form.setFieldsValue(formFields);
    }
    if (initialSchemaColumns?.length) {
      queueMicrotask(() => handleSetSchemaColumns(initialSchemaColumns));
    }
    if (initialUploadedColumns?.length) {
      queueMicrotask(() =>
        handleSetUploadedSchemaColumns(initialUploadedColumns),
      );
      const invalidInitial = invalidUploadedFromColumns(initialUploadedColumns);
      form.setFieldsValue({
        uploadedColumns: initialUploadedColumns.map((c) =>
          listItemFromPartial(c),
        ),
        ...(invalidInitial.length > 0
          ? {
              invalidColumns: invalidInitial.map((inv) =>
                listItemFromPartial(inv.data),
              ),
            }
          : {}),
      });
    }
    // Seed once when the provider mounts (drawer uses destroyOnHidden).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount-only seed
  }, []);

  const handleUpdateInvalidUploadedSchemaColumn = useCallback(
    (column: RowSchema) => {
      const validatedColumn = rowSchema.safeParse(column);

      if (!validatedColumn.success) {
        const prevInv = invalidUploadedSchemaColumnsRef.current;
        const invIdx = prevInv.findIndex((inv) => inv.data.id === column.id);
        const nextInvalidLen =
          invIdx === -1 ? prevInv.length + 1 : prevInv.length;

        setInvalidUploadedSchemaColumns((prev: InvalidColumns[]) => {
          const idx = prev.findIndex((inv) => inv.data.id === column.id);
          const entry = {
            ...validatedColumn,
            data: column as UploadedSchemaRow,
          };
          if (idx === -1) {
            return [...prev, entry];
          }
          const next = [...prev];
          next[idx] = entry;
          return next;
        });
        queueMicrotask(() => {
          void __internal_collectTabErrorsAfterValidate(
            uploadedAndInvalidColumnListValidatePaths(
              uploadedSchemaColumnsRef.current.length,
              nextInvalidLen,
            ),
          ).then(setValidationErrors);
        });
        return;
      }

      const prevUploaded = uploadedSchemaColumnsRef.current;
      const prevInvalid = invalidUploadedSchemaColumnsRef.current;
      const replaceIndex = prevUploaded.findIndex(
        (value) => value.id === column.id,
      );
      if (replaceIndex === -1) return;

      const nextUploaded = [...prevUploaded];
      nextUploaded[replaceIndex] = {
        ...validatedColumn.data,
        _field_type: SCHEMA_FIELD_TYPES.USER_DEFINED,
      };

      const nextInvalid = prevInvalid.filter(
        (inv) => inv.data.id !== column.id,
      );

      setUploadedSchemaColumns(nextUploaded);
      setInvalidUploadedSchemaColumns(nextInvalid);

      uploadedSchemaColumnsRef.current = nextUploaded;
      invalidUploadedSchemaColumnsRef.current = nextInvalid;

      form.setFieldsValue({
        uploadedColumns: nextUploaded.map((c) => listItemFromPartial(c)),
        invalidColumns:
          nextInvalid.length > 0
            ? nextInvalid.map((inv) => listItemFromPartial(inv.data))
            : [],
      });

      queueMicrotask(() => {
        void (async () => {
          try {
            await form.validateFields(
              UPLOADED_ROW_FIELD_KEYS.map((k) => [
                'uploadedColumns',
                replaceIndex,
                k,
              ]),
            );
          } catch {
            /* noop */
          }
          setValidationErrors(
            mergeImportInvalidIntoUploadedTab(
              transformFieldErrorsToTabErrors(form.getFieldsError()),
              invalidUploadedSchemaColumnsRef.current,
            ),
          );
        })();
      });
    },
    [form, __internal_collectTabErrorsAfterValidate],
  );

  const handleUpdateUploadedSchemaColumns = useCallback(
    (changedValues: unknown) => {
      if (!changedValuesMayAffectTabLists(changedValues)) {
        return;
      }
      const uploadedFormRows = form.getFieldValue('uploadedColumns') as unknown;
      if (!Array.isArray(uploadedFormRows)) {
        return;
      }

      const byId = new Map(
        (uploadedFormRows as UploadedSchemaRow[]).map((row) => [row?.id, row]),
      );
      // A search narrows the form to some rows, so each is matched by id and the rest stay.
      const nextUploaded = uploadedSchemaColumnsRef.current.map(
        (column) => byId.get(column.id) ?? column,
      );
      setUploadedSchemaColumns(nextUploaded);
      uploadedSchemaColumnsRef.current = nextUploaded;
      // An invalid row keeps what is typed so far, or the next edit elsewhere would put it back.
      const invalid = invalidUploadedSchemaColumnsRef.current.map((inv) => ({
        ...inv,
        data: { ...inv.data, ...(inv.data.id && byId.get(inv.data.id)) },
      }));
      if (invalid.length === 0) {
        return;
      }
      setInvalidUploadedSchemaColumns(invalid);
      invalidUploadedSchemaColumnsRef.current = invalid;

      for (const inv of invalid) {
        const id = inv.data.id;
        if (!id) continue;

        // By position only for a row with no id, since one with an id is some other row.
        const sameIndex =
          uploadedFormRows[nextUploaded.findIndex((u) => u.id === id)];
        const formRow =
          byId.get(id) ?? (sameIndex && !sameIndex.id ? sameIndex : undefined);
        if (!formRow) continue;

        const merged = { ...inv.data, ...formRow, id };
        const parsed = rowSchema.safeParse(merged);
        if (!parsed.success) continue;

        handleUpdateInvalidUploadedSchemaColumn(parsed.data);
      }
      queueMicrotask(() => {
        void __internal_collectTabErrorsAfterValidate(
          uploadedAndInvalidColumnListValidatePaths(
            uploadedSchemaColumnsRef.current.length,
            invalidUploadedSchemaColumnsRef.current.length,
          ),
        ).then(setValidationErrors);
      });
    },
    [
      form,
      handleUpdateInvalidUploadedSchemaColumn,
      __internal_collectTabErrorsAfterValidate,
    ],
  );

  const handleValidate = useCallback(() => {
    void __internal_collectTabErrorsAfterValidate().then(setValidationErrors);
  }, [__internal_collectTabErrorsAfterValidate]);

  const handleValidateColumnListsOnly = useCallback(() => {
    const uploaded = form.getFieldValue('uploadedColumns');
    const invalid = form.getFieldValue('invalidColumns');
    const schemaCols = form.getFieldValue('schemaColumns');
    const paths = allColumnTabListValidatePaths(
      Array.isArray(uploaded) ? uploaded.length : 0,
      Array.isArray(invalid) ? invalid.length : 0,
      Array.isArray(schemaCols) ? schemaCols.length : 0,
    );
    void __internal_collectTabErrorsAfterValidate(paths).then(
      setValidationErrors,
    );
  }, [form, __internal_collectTabErrorsAfterValidate]);

  const applyUserDefinedFieldTypeOnColumnEdits = useCallback(
    (
      changedValues: unknown,
      allValues: CreateSchemaFormData,
    ): CreateSchemaFormData => {
      const listKeys: ColumnListFormKey[] = [
        'uploadedColumns',
        'schemaColumns',
        'invalidColumns',
      ];
      let nextValues = allValues;
      const formPatches: Partial<CreateSchemaFormData> = {};

      for (const listKey of listKeys) {
        const editedIndices = indicesOfUserEditedListRows(
          changedValues,
          listKey,
        );
        if (editedIndices.size === 0) continue;

        const rows = allValues[listKey];
        if (!Array.isArray(rows)) continue;

        const marked = withUserDefinedFieldTypeOnEditedRows(
          rows,
          editedIndices,
        );
        const normalized = marked.map((column) => listItemFromPartial(column));
        formPatches[listKey] =
          normalized as CreateSchemaFormData[typeof listKey];
        nextValues = { ...nextValues, [listKey]: normalized };
      }

      if (Object.keys(formPatches).length > 0) {
        form.setFieldsValue(formPatches);
      }

      return nextValues;
    },
    [form],
  );

  const handleFormValuesChange = useCallback(
    (changedValues: unknown, allValues: CreateSchemaFormData) => {
      const valuesAfterFieldType = applyUserDefinedFieldTypeOnColumnEdits(
        changedValues,
        allValues,
      );

      handleUpdateUploadedSchemaColumns(changedValues);
      handleUpdateSchemaColumns(changedValues, valuesAfterFieldType);

      const touchedLists = changedValuesTriggerInvalidTabErrors(changedValues);
      const cv = changedValues as Record<string, unknown>;
      const schemaCols = valuesAfterFieldType.schemaColumns;
      const nextLen = Array.isArray(schemaCols) ? schemaCols.length : 0;
      const prevLen = prevSchemaColumnsLengthRef.current;

      const onlySchemaColumnsChanged =
        touchedLists &&
        cv !== null &&
        typeof cv === 'object' &&
        Object.keys(cv).length === 1 &&
        Object.hasOwn(cv, 'schemaColumns');

      const appendedSingleBlankRow =
        onlySchemaColumnsChanged &&
        Array.isArray(schemaCols) &&
        nextLen === prevLen + 1 &&
        isBlankSchemaListRow(schemaCols[nextLen - 1]);

      prevSchemaColumnsLengthRef.current = nextLen;

      /** List validators are async — avoid preemptive full validate when Add Column appends one blank row. */
      if (!touchedLists) {
        queueMicrotask(() => recomputeValidationErrors());
        return;
      }
      if (appendedSingleBlankRow) {
        queueMicrotask(() => recomputeValidationErrors());
        return;
      }
      queueMicrotask(() => handleValidateColumnListsOnly());
    },
    [
      handleUpdateUploadedSchemaColumns,
      handleUpdateSchemaColumns,
      applyUserDefinedFieldTypeOnColumnEdits,
      changedValuesTriggerInvalidTabErrors,
      recomputeValidationErrors,
      handleValidateColumnListsOnly,
    ],
  );

  const handleRemoveUploadedSchemaColumn = useCallback(
    (columnId: string | undefined) => {
      if (!columnId) return;

      const prevUploaded = uploadedSchemaColumnsRef.current;
      const prevInvalid = invalidUploadedSchemaColumnsRef.current;

      const inUploaded = prevUploaded.some((u) => u.id === columnId);
      const inInvalid = prevInvalid.some((inv) => inv.data.id === columnId);
      if (!inUploaded && !inInvalid) {
        return;
      }

      const nextUploaded = prevUploaded.filter((u) => u.id !== columnId);
      const nextInvalid = prevInvalid.filter((inv) => inv.data.id !== columnId);

      setUploadedSchemaColumns(nextUploaded);
      setInvalidUploadedSchemaColumns(nextInvalid);
      uploadedSchemaColumnsRef.current = nextUploaded;
      invalidUploadedSchemaColumnsRef.current = nextInvalid;

      form.setFieldsValue({
        uploadedColumns: nextUploaded.map((c) => listItemFromPartial(c)),
        invalidColumns:
          nextInvalid.length > 0
            ? nextInvalid.map((inv) => listItemFromPartial(inv.data))
            : [],
      });

      queueMicrotask(() => {
        void __internal_collectTabErrorsAfterValidate(
          uploadedAndInvalidColumnListValidatePaths(
            nextUploaded.length,
            nextInvalid.length,
          ),
        ).then(setValidationErrors);
      });
    },
    [form, __internal_collectTabErrorsAfterValidate],
  );

  const value = useMemo(
    () => ({
      form,
      chosenFileRef,
      uploadedSchemaColumns,
      handleSetUploadedSchemaColumns,
      invalidUploadedSchemaColumns,
      schemaColumns,
      handleSetSchemaColumns,
      handleUpdateSchemaColumns,
      handleFormValuesChange,
      formValidation,
      handleUpdateInvalidUploadedSchemaColumn,
      handleUpdateUploadedSchemaColumns,
      handleRemoveUploadedSchemaColumn,
      validationErrors,
      changedValuesTriggerInvalidTabErrors,
      recomputeValidationErrors,
      handleValidate,
      handleValidateColumnListsOnly,
    }),
    [
      form,
      uploadedSchemaColumns,
      handleSetUploadedSchemaColumns,
      invalidUploadedSchemaColumns,
      schemaColumns,
      handleSetSchemaColumns,
      handleUpdateSchemaColumns,
      handleFormValuesChange,
      formValidation,
      handleUpdateInvalidUploadedSchemaColumn,
      handleUpdateUploadedSchemaColumns,
      handleRemoveUploadedSchemaColumn,
      validationErrors,
      changedValuesTriggerInvalidTabErrors,
      recomputeValidationErrors,
      handleValidate,
      handleValidateColumnListsOnly,
    ],
  );

  const contextValue =
    process.env.NODE_ENV === 'test' && testValueProp
      ? {
          ...value,
          ...testValueProp,
        }
      : value;
  return (
    <CreateSchemaUploadContext.Provider value={contextValue}>
      {children}
    </CreateSchemaUploadContext.Provider>
  );
};

export const useCreateSchemaFormContext = () => {
  const ctx = useContext(CreateSchemaUploadContext);
  if (!ctx) {
    throw new Error(
      'useCreateSchemaFormContext must be used within CreateSchemaFormProvider',
    );
  }
  return ctx;
};
