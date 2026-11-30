import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { RESOURCE_TYPES } from '@/core/components/CreateSchemaForm/fieldType.constants';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { SchemaListScene } from '.';

// The router writes the URL back, so the provider and the scene read what was selected.
const nav = vi.hoisted(() => {
  const state = { params: new URLSearchParams() };
  return {
    state,
    router: {
      replace: vi.fn((url: string) => {
        state.params = new URLSearchParams(url.split('?')[1] ?? '');
      }),
    },
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.state.params,
  usePathname: () => '/schemas',
}));
vi.mock('@/Schemas/components/ListSchemaDetail', () => ({
  ListSchemaDetail: () => null,
}));
vi.mock('@/Schemas/components/ListSchemasTree', async () => {
  const { useListSchemasContext } =
    await import('@/core/contexts/ListSchemasContext');
  return {
    ListSchemasTree: () => (
      <ul>
        {useListSchemasContext().data.items.map((item) => (
          <li key={item.name}>{item.name}</li>
        ))}
      </ul>
    ),
  };
});

const schema = (name: string) => ({
  name,
  current: '1.0.0',
  versions: ['1.0.0'],
  updated_at: '',
  column_count: 0,
  resource_type: RESOURCE_TYPES.CORE,
});

let calls = 0;
const serveList = () =>
  server.use(
    http.get(API_CONFIG_MOCKS.schemas.default.mockedUrl, () => {
      calls += 1;
      return HttpResponse.json({
        items: ['s_alpha', 's_bravo'].map(schema),
        total_size: 2,
        next_page_token: null,
        objects: { items: [], children: {} },
      });
    }),
  );

const renderScene = (client: QueryClient, schemaTypes: string[]) =>
  render(<SchemaListScene meta={{ schemaTypes }} />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  calls = 0;
  nav.router.replace.mockClear();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('SchemaListScene', () => {
  it.each([
    { list: 'meta schemas', schemaTypes: ['meta'] },
    { list: 'other schemas', schemaTypes: ['common-header', 'hunts'] },
  ])(
    'keeps the $list schema the URL names on a cached list',
    async ({ schemaTypes }) => {
      nav.state.params = new URLSearchParams(
        'schema_path=s_bravo&schema_version=1.0.0',
      );
      serveList();
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      const first = renderScene(client, schemaTypes);
      expect(await screen.findByText('s_alpha')).toBeInTheDocument();
      first.unmount();

      renderScene(client, schemaTypes);
      expect(await screen.findByText('s_alpha')).toBeInTheDocument();
      await waitFor(() => expect(calls).toBe(2));

      expect(nav.router.replace).not.toHaveBeenCalled();
      expect(nav.state.params.get('schema_path')).toBe('s_bravo');
    },
  );

  it('selects the first schema and its version when the URL names none', async () => {
    nav.state.params = new URLSearchParams();
    serveList();

    renderScene(
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      ['meta'],
    );

    await waitFor(() =>
      expect(nav.state.params.get('schema_path')).toBe('s_alpha'),
    );
    expect(nav.state.params.get('schema_version')).toBe('1.0.0');
  });
});
