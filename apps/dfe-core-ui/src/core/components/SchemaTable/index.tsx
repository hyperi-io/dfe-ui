import { Table, TableProps } from '@/core/components/Table';
import { Tooltip } from '@/core/components/Tooltip';
import { IconEye, IconEyeOff, IconSearch } from '@repo/dfe-icons';
import { Button } from 'antd';

import uniq from 'lodash/uniq';
import { useMemo, useState } from 'react';
import { getColumnTitleText } from './SchemaTable.helpers';
import { SchemaTableTitle } from './SchemaTableTitle';

const TABLE_COLUMN_TITLE_DICT = {
  _field_type: 'Field Type',
  __rowId: 'Row ID',
  main_action: 'Main Action',
  name: 'Name',
  type: 'Type',
  expr: 'Expression',
  comment: 'Comment',
  attribute: 'Attribute',
  cardinality: 'Cardinality',
  use_case: 'Index Type',
};
interface SchemaTableProps<T extends object> extends TableProps<T> {
  searchableColumns?: string[];
  visibleColumns?: string[];
  lockedColumns?: string[];
  /** The width a column with none of its own keeps before the table scrolls sideways. */
  columnMinWidth?: number;
  showSearchableColumns?: {
    searchableColumnsOptions: { label: string; value: string }[];
    selectedSearchableColumns: string[];
    setSelectedSearchableColumns: (value: string[]) => void;
  };
}

export const SchemaTable = <T extends object>({
  visibleColumns: visibleColumnsProp = [],
  lockedColumns = [],
  columns: originalColumns = [],
  title,
  showSearchableColumns,
  columnMinWidth,
  scroll,
  ...props
}: SchemaTableProps<T>) => {
  const visibleColumns = useMemo(() => {
    return (
      uniq(visibleColumnsProp.concat(lockedColumns ?? [])) ??
      originalColumns?.map((column) => column.key as string) ??
      []
    );
  }, [visibleColumnsProp, originalColumns, lockedColumns]);
  const [selectedVisibleColumns, setSelectedVisibleColumns] =
    useState<string[]>(visibleColumns);
  const columnOptions = useMemo(() => {
    return (
      originalColumns?.map((column) => ({
        label: getColumnTitleText(column.title),
        value: column.key as string,
      })) ?? []
    );
  }, [originalColumns]);
  const columnKeys = useMemo(() => {
    return originalColumns?.map((column) => column.key as string) ?? [];
  }, [originalColumns]);

  const isAllColumnsVisible = useMemo(() => {
    return columnOptions.every((column) =>
      selectedVisibleColumns.includes(column.value),
    );
  }, [selectedVisibleColumns, columnOptions]);

  const filteredColumnsToDisplay = useMemo(() => {
    return originalColumns?.filter((column) => {
      return selectedVisibleColumns?.includes(column.key as string);
    });
  }, [originalColumns, selectedVisibleColumns]);

  const displayedColumns = filteredColumnsToDisplay?.concat([
    {
      title: 'Advanced',
      key: 'advanced',
      width: 90,
      align: 'center' as const,
      render: (_: unknown, record: T, index: number) => {
        const matchedSearchable =
          (record as { _matched_searchable?: string[] })._matched_searchable ??
          [];
        const columnSearchMatches =
          matchedSearchable?.filter(
            (column) => !selectedVisibleColumns.includes(column),
          ) ?? [];

        const searchMatchesLabel = `Additional search matches on columns: ${columnSearchMatches.map((column) => TABLE_COLUMN_TITLE_DICT[column as keyof typeof TABLE_COLUMN_TITLE_DICT] ?? column).join(', ')}`;
        const advancedLabel = isAllColumnsVisible
          ? 'Hide Advanced'
          : 'Show Advanced';

        return (
          <div className="flex items-center justify-center relative">
            {columnSearchMatches.length > 0 && (
              <Tooltip
                title={searchMatchesLabel}
                destroyOnHidden
                key={index}
                placement="left"
              >
                <Button
                  aria-label={searchMatchesLabel}
                  className="absolute -left-5 bg-yellow-500"
                  htmlType="button"
                  size="small"
                  shape="circle"
                  type="primary"
                  color="yellow"
                  icon={<IconSearch />}
                />
              </Tooltip>
            )}
            <Tooltip title={advancedLabel} destroyOnHidden>
              <Button
                aria-label={advancedLabel}
                htmlType="button"
                size="small"
                shape="circle"
                onClick={() =>
                  setSelectedVisibleColumns(
                    isAllColumnsVisible ? visibleColumns : columnKeys,
                  )
                }
                icon={isAllColumnsVisible ? <IconEyeOff /> : <IconEye />}
              />
            </Tooltip>
          </div>
        );
      },
    },
  ]);

  // A fixed-layout table shares its width out however narrow that gets.
  const scrollWithFloor = columnMinWidth
    ? {
        ...scroll,
        x: displayedColumns.reduce(
          (total, column) => total + Number(column.width ?? columnMinWidth),
          0,
        ),
      }
    : scroll;

  return (
    <Table<T>
      title={() => (
        <SchemaTableTitle
          title={title}
          selectedVisibleColumns={selectedVisibleColumns}
          columns={columnOptions}
          setSelectedVisibleColumns={setSelectedVisibleColumns}
          lockedColumns={lockedColumns}
          showSearchableColumns={showSearchableColumns}
        />
      )}
      columns={displayedColumns}
      {...(scrollWithFloor && { scroll: scrollWithFloor })}
      {...props}
    />
  );
};
