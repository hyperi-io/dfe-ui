import { SchemaColumnRow } from '@/core/components/CreateSchemaForm/AddSchemaTable/types';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { GenericErrorCard } from '@/core/components/GenericError';
import { SchemaTable } from '@/core/components/SchemaTable';
import { Tooltip } from '@/core/components/Tooltip';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { ReadErrorNotice } from '@/Sources/components/ReadErrorNotice';
import { useFetchInfiniteSourceColumns } from '@/Sources/hooks/useFetchInfiniteSourceColumns';
import { IconInfoCircle } from '@repo/dfe-icons';
import { Spin, Tag } from 'antd';
import { useCallback } from 'react';

// Each box from the tab to the table body may shrink, so the body alone scrolls.
const FIT_TABLE = [
  'flex flex-col',
  '[&_:is(.ant-table-wrapper,.ant-spin,.ant-spin-container,.ant-table,.ant-table-container)]:flex',
  '[&_:is(.ant-table-wrapper,.ant-spin,.ant-spin-container,.ant-table,.ant-table-container)]:flex-col',
  '[&_:is(.ant-table-wrapper,.ant-spin,.ant-spin-container,.ant-table,.ant-table-container)]:min-h-0',
  '[&_.ant-table-header]:shrink-0',
  '[&_.ant-table-body]:min-h-32',
].join(' ');

export const SourceColumnsTabContent = ({
  source_name,
  version,
}: {
  source_name: string;
  version: string;
}) => {
  const { componentHeight: tableHeight } = useSetComponentHeight({
    offset: 400,
  });
  const {
    data,
    error,
    refetch,
    isLoading,
    fetchNextPage: fetchNextPageSourceColumns,
    hasNextPage: hasNextPageSourceColumns,
    isFetchingNextPage: isFetchingNextPageSourceColumns,
  } = useFetchInfiniteSourceColumns({
    source_name,
    version,
    page_size: 50,
  });

  const { items: sourceColumns = [], total_size: total = 0 } = data ?? {};

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement, UIEvent>) => {
      const el = e.currentTarget;
      const { scrollTop, scrollHeight, clientHeight } = el;

      if (!hasNextPageSourceColumns || isFetchingNextPageSourceColumns) return;

      // Fetch data when user is near the bottom
      if (scrollHeight - scrollTop - clientHeight < 40) {
        void fetchNextPageSourceColumns();
      }
    },
    [
      hasNextPageSourceColumns,
      isFetchingNextPageSourceColumns,
      fetchNextPageSourceColumns,
    ],
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spin />
        <p className="sr-only">Loading source columns</p>
      </div>
    );
  }

  if (error && sourceColumns.length === 0) {
    return (
      <GenericErrorCard
        title="Error fetching source columns"
        description={error.message}
      />
    );
  }
  // The engine can leave the total out of a page that has rows.
  const columnCount = total || sourceColumns.length;
  const columns = [
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'Type',
      dataIndex: 'type',
      key: 'type',
      render: (value: string, record: SchemaColumnRow) => {
        return (
          <span className="flex items-center gap-1">
            {value}
            {record.ch_override && (
              <span className="text-xs bg-foreground/10 px-1 py-0.5 rounded-md dark:bg-dark-foreground/10 ml-auto">
                Override:{' '}
                {record.ch_override.startsWith('Enum16') ? (
                  <Tooltip
                    destroyOnHidden
                    title={
                      <div className="flex flex-col gap-2">
                        <p>
                          {record.ch_override.split('(')[1].split(',')[0] +
                            ' Values'}
                        </p>
                        <ul>
                          {record.ch_override
                            ?.replace(')', '')
                            .split('(')[1]
                            .split(',')
                            .map((value) => (
                              <li key={value}>{value}</li>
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
            )}
          </span>
        );
      },
    },
    {
      title: 'Attribute',
      dataIndex: 'attribute',
      key: 'attribute',
      render: (attribute?: string[] | null) =>
        attribute && attribute.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {attribute.map((item) => (
              <Tag className="m-0" key={item}>
                {item}
              </Tag>
            ))}
          </span>
        ) : null,
    },
    {
      title: 'Cardinality',
      dataIndex: 'cardinality',
      key: 'cardinality',
    },
    {
      title: 'Index Type',
      dataIndex: 'use_case',
      key: 'use_case',
    },
    {
      title: 'Comment',
      dataIndex: 'description',
      key: 'comment',
    },
  ];

  return (
    <CustomScrollbar className={FIT_TABLE}>
      {error && (
        <div className="mb-4 shrink-0">
          <ReadErrorNotice
            title="Could not refresh the source columns"
            error={error}
            onRetry={() => void refetch()}
          />
        </div>
      )}
      <SchemaTable<SchemaColumnRow>
        rowKey="name"
        title={() => (
          <div className="flex items-center justify-between w-full">
            <p>
              {' '}
              {columnCount > 0 ? (
                <>{columnCount} columns</>
              ) : (
                <>No columns loaded</>
              )}{' '}
            </p>
          </div>
        )}
        visibleColumns={[
          'name',
          'type',
          'attribute',
          'cardinality',
          'use_case',
          'comment',
        ]}
        lockedColumns={['_field_type', 'name']}
        dataSource={sourceColumns ?? []}
        columns={columns}
        loading={isFetchingNextPageSourceColumns}
        scroll={{ y: tableHeight, x: 'max-content' }}
        locale={{
          emptyText: (
            <div className="flex items-center justify-center gap-2 text-foreground-muted dark:text-dark-foreground-muted">
              <IconInfoCircle className="w-4 h-4" />
              <p>No columns loaded</p>
            </div>
          ),
        }}
        onScroll={handleScroll}
      />
    </CustomScrollbar>
  );
};
