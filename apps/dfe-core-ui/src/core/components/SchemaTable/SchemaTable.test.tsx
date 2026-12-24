import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SchemaTable } from '.';

const columns = [
  { key: 'kind', dataIndex: 'kind', width: 40 },
  { key: 'name', dataIndex: 'name', title: 'Name' },
  { key: 'type', dataIndex: 'type', title: 'Type' },
];

describe('SchemaTable', () => {
  it('keeps its columns readable by scrolling rather than squeezing them', () => {
    const { container } = render(
      <SchemaTable
        columns={columns}
        visibleColumns={['kind', 'name', 'type']}
        dataSource={[{ kind: 'k', name: 'host', type: 'string' }]}
        rowKey="name"
        scroll={{ y: 300 }}
        columnMinWidth={110}
      />,
    );

    // Two columns at the floor, the 40px one and the 90px Advanced column.
    expect(
      container.querySelector<HTMLTableElement>('.ant-table-body table')?.style,
    ).toMatchObject({ width: '350px', minWidth: '100%' });
  });
});
