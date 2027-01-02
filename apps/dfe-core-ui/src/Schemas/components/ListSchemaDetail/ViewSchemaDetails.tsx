import { RESOURCE_TYPES } from '@/core/components/CreateSchemaForm/fieldType.constants';
import { RbacProtected } from '@/core/components/RbacProtected';
import { SchemaTable } from '@/core/components/SchemaTable';
import { Tooltip } from '@/core/components/Tooltip';
import { YAML_POSTFIX } from '@/core/config/environmentVariables';
import { fieldTypeIconSwitch } from '@/core/constants/resourceType.constants';
import { useListSchemasContext } from '@/core/contexts/ListSchemasContext';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { CreateSchemaVersionDrawer } from '@/Schemas/components/CreateSchemaVersionDrawer';
import {
  SchemaDetailColumnFilterField,
  SchemaDetailColumnFilters,
  TMetaSchemaDetailResponse,
} from '@/Schemas/hooks/useFetchInfiniteSchemaDetailColumns/types';
import { IconInfoCircle } from '@repo/dfe-icons';
import { Button, Input, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { UIEventHandler, useCallback, useMemo } from 'react';
import {
  createSchemaDetailTextColumnFilter,
  renderSchemaDetailFilteredCell,
} from './ListSchemaDetail.helper';
import { UpdateCurrentVersionSelect } from './UpdateCurrentVersionSelect';
import { UpdateVersionSummaryInput } from './UpdateVersionSummaryInput';

interface ViewSchemaDetailsProps extends TMetaSchemaDetailResponse {
  columnFilters: SchemaDetailColumnFilters;
  columnFilterResetKey: number;
  onColumnFilterChange: (
    filterKey: SchemaDetailColumnFilterField,
    value: string | undefined,
  ) => void;
  onClearAllFilters: () => void;
  onSuccess?: () => void;
  isLoading?: boolean;
  onScroll?: UIEventHandler<HTMLDivElement>;
  /** The shown schema is the last one read, while the selected one loads. */
  isPlaceholderData?: boolean;
  /** The last read of the schema failed, so what it shows can't be changed. */
  readFailed?: boolean;
  showSearchableColumns?: {
    searchableColumnsOptions: {
      label: string;
      value: SchemaDetailColumnFilterField;
    }[];
    selectedSearchableColumns: string[];
    setSelectedSearchableColumns: (value: string[]) => void;
  };
}

type SchemaColumnItem = TMetaSchemaDetailResponse['items'][number];

export const ViewSchemaDetails = ({
  current: currentVersion,
  versions: allVersions,
  version: selectedVersion,
  items,
  total_size,
  path,
  selected,
  columnFilters,
  columnFilterResetKey,
  onColumnFilterChange,
  onSuccess,
  isLoading,
  onScroll,
  isPlaceholderData = false,
  readFailed = false,
  onClearAllFilters,
  showSearchableColumns,
  resource_type,
}: ViewSchemaDetailsProps) => {
  const { selectedSchemaPath, selectedSchemaVersion, setSelectedSchema } =
    useListSchemasContext();
  const handleSetSelectedSchema = useCallback(
    (version: string) => {
      setSelectedSchema({
        schema_path: path,
        schema_version: version,
      });
      onClearAllFilters();
    },
    [path, setSelectedSchema, onClearAllFilters],
  );
  const totalColumns = total_size ?? items.length;
  const coreResource = resource_type === RESOURCE_TYPES.CORE;
  // A column search also reads as placeholder data, over the schema already shown.
  const isOtherSchema =
    isPlaceholderData &&
    (path !== selectedSchemaPath || selected !== selectedSchemaVersion);
  const isStale = isOtherSchema || readFailed;

  const { componentHeight } = useSetComponentHeight({
    offset: 360,
  });

  const tableColumns = useMemo((): ColumnsType<SchemaColumnItem> => {
    const columnFilter = (
      title: string,
      filterKey: SchemaDetailColumnFilterField,
    ) =>
      createSchemaDetailTextColumnFilter<SchemaColumnItem>(
        title,
        filterKey,
        columnFilters[filterKey],
        columnFilterResetKey,
        onColumnFilterChange,
      );

    return [
      {
        dataIndex: '_field_type',
        key: '_field_type',
        width: 40,
        render: (field_type: string) => {
          return (
            <Tooltip destroyOnHidden title={field_type}>
              <Button
                type="text"
                size="small"
                shape="circle"
                icon={fieldTypeIconSwitch(field_type)}
              />
            </Tooltip>
          );
        },
      },
      {
        dataIndex: 'name',
        key: 'name',
        ...columnFilter('Name', 'name'),
        render: (name: string) =>
          renderSchemaDetailFilteredCell({
            value: name,
            filterTerms: [columnFilters.name, columnFilters.search],
            isSearchable:
              showSearchableColumns?.selectedSearchableColumns.includes(
                'name',
              ) ?? false,
          }),
      },
      {
        dataIndex: 'type',
        key: 'type',
        ...columnFilter('Type', 'type'),
        render: (type: string, record: SchemaColumnItem) => (
          <span className="flex items-center gap-1">
            {renderSchemaDetailFilteredCell({
              value: type,
              filterTerms: [columnFilters.type, columnFilters.search],
              isSearchable:
                showSearchableColumns?.selectedSearchableColumns.includes(
                  'type',
                ) ?? false,
            })}
            {record.ch_override ? (
              <span className="text-xs bg-foreground/10 px-1 py-0.5 rounded-md dark:bg-dark-foreground/10 ml-auto">
                Override:{' '}
                {record.ch_override.startsWith('Enum16') ? (
                  <Tooltip
                    destroyOnHidden
                    title={
                      <div className="flex flex-col gap-2">
                        <p className="text-sm font-medium">
                          {record.ch_override.split('(')[0] + ' Values'}
                        </p>
                        <ul>
                          {record.ch_override
                            ?.replace(')', '')
                            .split('(')[1]
                            .split(',')
                            .map((value) => (
                              <li key={value}>{value},</li>
                            ))}
                        </ul>
                      </div>
                    }
                  >
                    <span>{record.ch_override.split('(')[0]}</span>
                  </Tooltip>
                ) : (
                  record.ch_override
                )}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        dataIndex: 'attribute',
        key: 'attribute',
        ...columnFilter('Attribute', 'attribute'),
        render: (attribute: string[]) =>
          renderSchemaDetailFilteredCell({
            value: attribute?.length > 0 ? attribute.join(', ') : undefined,
            filterTerms: [columnFilters.attribute, columnFilters.search],
            isSearchable:
              showSearchableColumns?.selectedSearchableColumns.includes(
                'attribute',
              ) ?? false,
          }),
      },
      {
        title: 'Cardinality',
        dataIndex: 'cardinality',
        key: 'cardinality',
        render: (cardinality?: string | null) => cardinality || undefined,
      },
      {
        dataIndex: 'use_case',
        key: 'use_case',
        ...columnFilter('Index Type', 'use_case'),
        render: (use_case: string) =>
          renderSchemaDetailFilteredCell({
            value: use_case,
            filterTerms: [columnFilters.use_case, columnFilters.search],
            isSearchable:
              showSearchableColumns?.selectedSearchableColumns.includes(
                'use_case',
              ) ?? false,
          }),
      },
      {
        dataIndex: 'expr',
        key: 'expr',
        ...columnFilter('Expression (CTE)', 'expr'),
        render: (expr: string) =>
          renderSchemaDetailFilteredCell({
            value: expr,
            filterTerms: [columnFilters.expr, columnFilters.search],
            isSearchable:
              showSearchableColumns?.selectedSearchableColumns.includes(
                'expr',
              ) ?? false,
          }),
      },
      {
        dataIndex: 'comment',
        key: 'comment',
        ...columnFilter('Comment', 'comment'),
        render: (comment: string) =>
          renderSchemaDetailFilteredCell({
            value: comment,
            filterTerms: [columnFilters.comment, columnFilters.search],
            isSearchable:
              showSearchableColumns?.selectedSearchableColumns.includes(
                'comment',
              ) ?? false,
          }),
      },
    ];
  }, [
    columnFilters,
    columnFilterResetKey,
    onColumnFilterChange,
    showSearchableColumns,
  ]);

  const versions = useMemo(() => {
    return allVersions.map((version) => ({
      label: `${version}${currentVersion === version ? ' (Current)' : ''}`,
      value: version,
    }));
  }, [allVersions, currentVersion]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-full flex-wrap justify-between gap-4">
        <dl className="grid min-w-0 flex-1 basis-80 grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <dt className="font-medium text-foreground/40 dark:text-dark-foreground/40">
            File pathname:
          </dt>
          <dd>
            {path}
            {YAML_POSTFIX}
          </dd>
          <dt className="font-medium text-foreground/40 dark:text-dark-foreground/40">
            Current Version:
          </dt>
          <dd>
            <RbacProtected action={RbacProtected.rbacActions.schema_write}>
              <RbacProtected.Unrestricted>
                <UpdateCurrentVersionSelect
                  key={path}
                  editable={!isStale}
                  versions={versions}
                  path={path}
                  currentVersion={currentVersion}
                  onSuccess={(values) => {
                    handleSetSelectedSchema(values.current);
                    onSuccess?.();
                  }}
                />
              </RbacProtected.Unrestricted>
              <RbacProtected.Restricted className="justify-start opacity-100">
                <UpdateCurrentVersionSelect
                  versions={versions}
                  editable={false}
                  path={path}
                  currentVersion={currentVersion}
                  onSuccess={(values) => {
                    handleSetSelectedSchema(values.current);
                    onSuccess?.();
                  }}
                />
              </RbacProtected.Restricted>
            </RbacProtected>
          </dd>
          <dt className="font-medium text-foreground/40 dark:text-dark-foreground/40">
            Summary:
          </dt>
          <dd>
            <RbacProtected action={RbacProtected.rbacActions.schema_write}>
              <RbacProtected.Unrestricted>
                <UpdateVersionSummaryInput
                  // A draft belongs to the version it was opened on.
                  key={`${path}@${selectedSchemaVersion}`}
                  path={path}
                  version={selectedSchemaVersion ?? ''}
                  summary={selectedVersion.summary}
                  onSuccess={onSuccess}
                  editable={!coreResource && !isStale}
                />
              </RbacProtected.Unrestricted>
              <RbacProtected.Restricted className="opacity-100">
                <UpdateVersionSummaryInput
                  path={path}
                  version={selectedSchemaVersion ?? ''}
                  summary={selectedVersion.summary}
                  editable={false}
                  onSuccess={onSuccess}
                />
              </RbacProtected.Restricted>
            </RbacProtected>
          </dd>
        </dl>

        <div className="flex flex-col gap-2 items-center justify-end">
          <div className="flex flex-row gap-2 items-center mb-auto">
            <p>Version:</p>
            <Select
              className="w-48"
              options={versions}
              disabled={isOtherSchema}
              value={selectedSchemaVersion}
              onChange={(value) => {
                handleSetSelectedSchema(value);
              }}
            />
          </div>
          <CreateSchemaVersionDrawer
            disabled={coreResource || isStale}
            classNames={{ trigger: 'ml-auto' }}
            schema={{
              path,
              current: currentVersion,
              selected: selected ?? selectedSchemaVersion ?? '',
              version: selectedVersion,
              items,
              versions: allVersions,
              resource_type,
            }}
          />
        </div>
      </div>

      <SchemaTable<SchemaColumnItem>
        columns={tableColumns}
        visibleColumns={[
          '_field_type',
          'name',
          'type',
          'cardinality',
          'expr',
          'comment',
        ]}
        lockedColumns={['_field_type', 'name']}
        showSearchableColumns={showSearchableColumns}
        title={() => (
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <p>
              {totalColumns > 0 ? (
                <>{totalColumns} columns</>
              ) : (
                <>No columns loaded</>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <Input.Search
                allowClear
                className="w-48"
                placeholder="Search columns"
                value={columnFilters.search ?? ''}
                onChange={(e) => {
                  onColumnFilterChange('search', e.target.value || undefined);
                }}
              />
              <Button
                onClick={() => {
                  onClearAllFilters();
                }}
                htmlType="button"
                disabled={Object.keys(columnFilters).length === 0}
              >
                Clear All Filters
              </Button>
            </div>
          </div>
        )}
        dataSource={items}
        rowKey="name"
        loading={isLoading}
        pagination={false}
        locale={{
          emptyText: (
            <div className="flex items-center justify-center gap-2 text-foreground-muted dark:text-dark-foreground-muted">
              <IconInfoCircle className="w-4 h-4" />
              <p>No columns loaded</p>
            </div>
          ),
        }}
        scroll={{ y: componentHeight }}
        columnMinWidth={110}
        onScroll={onScroll}
      />
    </div>
  );
};
