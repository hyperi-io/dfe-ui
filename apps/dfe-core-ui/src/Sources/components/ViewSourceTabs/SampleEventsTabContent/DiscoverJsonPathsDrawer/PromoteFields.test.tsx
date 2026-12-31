import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  PromoteRowsProvider,
  usePromoteRowsContext,
} from '@/Sources/components/ViewSourceTabs/contexts/PromoteRows.context';
import { SampleEventsTabContent } from '@/Sources/components/ViewSourceTabs/SampleEventsTabContent';
import { SourceDetailsProvider } from '@/Sources/contexts/SourceDetailsContext';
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

const search = vi.hoisted(
  () => new URLSearchParams('source_name=okta&source_version=1.0.0'),
);
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => search,
  usePathname: () => '/sources',
}));

// jsdom cannot load Ace, and no editor is shown on this path.
vi.mock('@/core/components/AceEditor', () => ({ AceEditor: () => null }));

const Pick = () => {
  const { handleAddPromoteField } = usePromoteRowsContext();
  return (
    <button
      type="button"
      onClick={() => ['user', 'host'].forEach(handleAddPromoteField)}
    >
      Pick fields
    </button>
  );
};

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withListSourcesProvider()
  .withWrapper(({ children }) => <App>{children}</App>);

const page = (
  <SourceDetailsProvider>
    <PromoteRowsProvider source_name="okta" version="1.0.0">
      <Pick />
      <SampleEventsTabContent />
    </PromoteRowsProvider>
  </SourceDetailsProvider>
);

const engine = (refused: string[]) => [
  http.get('/api/v1/sources', () =>
    HttpResponse.json({ items: [], total: 0, page: 1, page_size: 50 }),
  ),
  ...['/api/v1/sources/okta', '/api/v1/sources/okta/versions/1.0.0'].map(
    (url) =>
      http.get(url, () =>
        HttpResponse.json({
          source: 'okta',
          deployed_version: '1.0.0',
          version: { schema: { meta_schema: 'meta/okta' } },
        }),
      ),
  ),
  http.get('/api/v1/schemas', () =>
    HttpResponse.json({ items: [], total: 0, page: 1, page_size: 50 }),
  ),
  http.get('/api/v1/schemas/okta/sample-rows', () =>
    HttpResponse.json({ rows: [], columns: [], promoted: [] }),
  ),
  http.get('/api/v1/schemas/okta/json-paths', ({ request }) => {
    const paths = new URL(request.url).searchParams.get('paths') ?? '';
    return HttpResponse.json({
      paths: paths
        .split(',')
        .map((path) => ({ path, column: { name: path, type: 'String' } })),
    });
  }),
  http.post('/api/v1/schemas/okta/promote-field', ({ request }) => {
    const dryRun = new URL(request.url).searchParams.get('dry_run') === 'true';
    return HttpResponse.json({
      source_name: 'okta',
      results: ['user', 'host'].map((path) =>
        !dryRun && refused.includes(path)
          ? { json_path: path, status: 'error', error: `no type for ${path}` }
          : { json_path: path, status: 'ok' },
      ),
      diff: { new_columns: [{ name: 'user' }, { name: 'host' }] },
    });
  }),
];

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('a field promotion the engine did not take whole', () => {
  it.each([
    {
      outcome: 'every field failed',
      refused: ['user', 'host'],
      title: 'No fields were promoted',
    },
    {
      outcome: 'one field failed',
      refused: ['host'],
      title: 'Only 1 of 2 fields were promoted',
    },
  ])(
    'keeps what failed selected and says why when $outcome',
    async ({ refused, title }) => {
      server.use(...engine(refused));
      const user = userEvent.setup();
      render(page, { wrapper });

      await user.click(
        await screen.findByRole('button', { name: 'Pick fields' }),
      );
      for (const name of ['Promote Fields', 'Test Promote', 'Promote Fields']) {
        const buttons = await screen.findAllByRole('button', { name });
        await user.click(buttons.at(-1) as HTMLElement);
      }

      expect(await screen.findByText(title)).toBeInTheDocument();
      for (const path of refused) {
        expect(
          screen.getByText(`: no type for ${path}`, { exact: false }),
        ).toBeInTheDocument();
      }
      expect(screen.queryByText(/successfully/)).toBeNull();
      await waitFor(() =>
        expect(
          screen
            .getAllByRole('button', {
              name: 'Remove field from promoted fields',
              hidden: true,
            })
            .map((button) => button.parentElement?.textContent),
        ).toEqual(refused),
      );
    },
    20_000,
  );
});
