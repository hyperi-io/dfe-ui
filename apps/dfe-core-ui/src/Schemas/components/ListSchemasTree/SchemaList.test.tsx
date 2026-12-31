import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SchemaList } from './SchemaList';

vi.mock('@/core/contexts/ListSchemasContext', () => ({
  useListSchemasContext: () => ({
    data: { items: [], objects: { items: [], children: {} } },
    error: new Error('the engine is away'),
    isLoading: false,
    filters: {},
    hasFilters: false,
    setFilters: vi.fn(),
    setSelectedSchema: vi.fn(),
  }),
}));
// Its code editor doesn't load in jsdom.
vi.mock('@/core/components/CreateSchemaDrawer', () => ({
  CreateSchemaDrawer: () => null,
}));

const { wrapper } = buildTestWrapper().withReactQuery();

it('says why a first read of the schemas failed, not that there are none', () => {
  render(<SchemaList />, { wrapper });

  expect(screen.getByText('the engine is away')).toBeInTheDocument();
  expect(screen.queryByText('No schemas found')).toBeNull();
});
