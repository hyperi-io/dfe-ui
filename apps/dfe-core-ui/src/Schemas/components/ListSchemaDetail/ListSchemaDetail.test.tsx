import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { ListSchemasProvider } from '@/core/contexts/ListSchemasContext';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ListSchemaDetail } from '.';

const nav = vi.hoisted(() => ({
  params: new URLSearchParams(
    'schema_path=meta/network/dns&schema_version=1.0.0',
  ),
  router: { replace: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.params,
  usePathname: () => '/schemas',
}));
// The drawer's forms load a code editor jsdom can't, and nothing here opens it.
vi.mock('@/core/components/CreateSchemaForm', () => ({
  CreateSchemaForm: () => null,
}));
vi.mock('@/core/components/ReviewCreateSchemaForm', () => ({
  ReviewCreateSchemaForm: () => null,
}));

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => (
    <App>
      <ListSchemasProvider schemaTypes={['meta']}>
        {children}
      </ListSchemasProvider>
    </App>
  ));

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('ListSchemaDetail', () => {
  it('leaves the version controls on while a column search is read', async () => {
    const searched: string[] = [];
    server.use(
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ user_id: 'admin', roles: [], permissions: ['*'] }),
      ),
      http.get('/api/v1/schemas', () =>
        HttpResponse.json({
          items: [],
          objects: { items: [], children: {} },
          total_size: 0,
          next_page_token: null,
        }),
      ),
      http.get('/api/v1/schemas/*', async ({ request }) => {
        const search = new URL(request.url).searchParams.get('search');
        if (search) {
          searched.push(search);
          // Never answered, so the page stays on the unfiltered columns.
          await new Promise(() => {});
        }
        return HttpResponse.json({
          path: 'meta/network/dns',
          current: '1.0.0',
          selected: '1.0.0',
          versions: ['1.0.0'],
          version: { summary: 'DNS' },
          resource_type: 'custom',
          items: [{ name: 'timestamp', type: 'DateTime' }],
          total_size: 1,
          next_page_token: null,
        });
      }),
    );
    const user = userEvent.setup();
    render(<ListSchemaDetail />, { wrapper });
    const addVersion = () =>
      screen.getByRole('button', { name: /Add Schema Version/ });
    await waitFor(() => expect(addVersion()).toBeEnabled());

    await user.type(screen.getByPlaceholderText('Search columns'), 'time');
    await waitFor(() => expect(searched).toContain('time'));

    expect(addVersion()).toBeEnabled();
    for (const picker of screen.getAllByRole('combobox')) {
      expect(picker).toBeEnabled();
    }
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(2);
  }, 30_000);
});
