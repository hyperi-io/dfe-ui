import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldMapsList } from './FieldMapsList';

const list = vi.hoisted(() => ({
  isLoading: false,
  error: null as Error | null,
  setFilters: vi.fn(),
}));

vi.mock('@/core/contexts/ListFieldMapsContext', () => ({
  useListFieldMapsContext: () => ({
    data: { items: [] },
    filters: { search: 'dns', standard: 'ecs', sort_by: 'source' },
    hasFilters: true,
    selectedFieldMap: null,
    setSelectedFieldMap: vi.fn(),
    ...list,
  }),
}));

const { wrapper } = buildTestWrapper().withReactQuery();
const NONE = 'No field maps match your filters';

afterEach(() => {
  list.isLoading = false;
  list.error = null;
  vi.clearAllMocks();
});

describe('FieldMapsList', () => {
  it('says why a first read failed, not that there are none', () => {
    list.error = new Error('the engine is away');

    render(<FieldMapsList />, { wrapper });

    expect(screen.getByText('the engine is away')).toBeInTheDocument();
    expect(screen.queryByText(NONE)).toBeNull();
  });

  it('does not say there are none while it reads', () => {
    list.isLoading = true;

    render(<FieldMapsList />, { wrapper });

    expect(screen.queryByText(NONE)).toBeNull();
  });

  it('clears the search and the standard, and keeps the sort', async () => {
    render(<FieldMapsList />, { wrapper });

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Clear Filters' }));

    expect(list.setFilters).toHaveBeenCalledWith({
      search: undefined,
      standard: undefined,
      sort_by: 'source',
    });
  });
});
