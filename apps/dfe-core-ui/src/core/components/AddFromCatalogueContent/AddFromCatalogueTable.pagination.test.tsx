import { TSourceCatalogueItem } from '@/core/hooks/useFetchInfiniteSourceCatalogues/types';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AddFromCatalogueFormValues } from './AddFromCatalogueForm';
import { AddFromCatalogueTable } from './AddFromCatalogueTable';

let totalSize = 1064;

vi.mock('@/core/hooks/useFetchInfiniteSourceCatalogues', () => ({
  useFetchInfiniteSourceCatalogues: ({
    page = 1,
    page_size = 50,
  }: {
    page?: number;
    page_size?: number;
  } = {}) => ({
    data: {
      items: Array.from({ length: page_size }, (_, index) =>
        catalogueItem((page - 1) * page_size + index),
      ),
      total_size: totalSize,
    },
    isLoading: false,
    isFetchingNextPage: false,
  }),
}));

const { wrapper } = buildTestWrapper().withTheme().withReactQuery();

const catalogueItem = (index: number): TSourceCatalogueItem => ({
  name: `entry-${index}`,
  package: 'pkg',
  data_stream: 'stream',
  dataset: 'dataset',
  datasets: ['dataset'],
  intakes: ['beats'],
  default_intake: 'beats',
  has_schema: true,
  variants: [],
  availability: 'available',
  availability_reason: '',
  runnable: true,
  runnable_reason: 'string',
  runnable_intakes: ['beats'],
});

const Harness = () => {
  const [selectedEntries, setSelectedEntries] = useState<
    AddFromCatalogueFormValues[]
  >([]);
  return (
    <AddFromCatalogueTable
      selectedEntries={selectedEntries}
      onSelectedEntriesChange={setSelectedEntries}
    />
  );
};

describe('AddFromCatalogueTable pagination', () => {
  it('shows the requested page while entries stay selected', async () => {
    const user = userEvent.setup();
    render(<Harness />, { wrapper });

    expect(screen.getByText('entry-0')).toBeInTheDocument();
    expect(screen.getByText('10 of 1064 entries shown')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Select row 1'));
    expect(screen.getByText(/1 entries selected/)).toBeInTheDocument();

    await user.click(
      screen.getByText('3', { selector: '.ant-pagination-item a' }),
    );

    expect(screen.getByText('entry-20')).toBeInTheDocument();
    expect(screen.getByText('entry-29')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'No catalogue is mounted on this deployment, or nothing matches the filter.',
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/1 entries selected/)).toBeInTheDocument();
  });

  it('moves to the last page once the list shrinks past the one shown', async () => {
    const user = userEvent.setup();
    const view = render(<Harness />, { wrapper });
    await user.click(
      screen.getByText('3', { selector: '.ant-pagination-item a' }),
    );

    totalSize = 15;
    view.rerender(<Harness />);

    expect(screen.getByText('entry-10')).toBeInTheDocument();
  });
});
