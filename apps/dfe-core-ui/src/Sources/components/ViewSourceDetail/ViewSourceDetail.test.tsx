import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { SourceDetailsProvider } from '@/Sources/contexts/SourceDetailsContext';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ViewSourceDetail } from '.';

const { searchParamsRef } = vi.hoisted(() => ({
  searchParamsRef: { current: new URLSearchParams() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => searchParamsRef.current,
  usePathname: () => '/sources',
}));

// The detail tabs reach the code editor, which a jsdom run has no ace for.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => null,
}));
vi.mock('@/Sources/components/ViewSourceTabs', () => ({
  ViewSourceDetailTabs: (props: { selectedSourceVersion: string }) => (
    <p>tabs on {props.selectedSourceVersion}</p>
  ),
}));

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
global.IntersectionObserver = MockIntersectionObserver as any;

const notFound = (name: string) =>
  HttpResponse.json(
    { title: 'Error', code: 'not_found', detail: `Source ${name} not found` },
    { status: 404 },
  );

const server = setupServer(
  http.get('/api/v1/sources', () =>
    HttpResponse.json({
      items: [
        {
          name: 'okta',
          current: '1.0.0',
          versions: ['1.0.0'],
          resource_type: 'custom',
          display_name: 'Okta',
          enabled: true,
        },
      ],
      objects: { items: [], children: {} },
      total_size: 1,
      next_page_token: null,
    }),
  ),
  http.get('/api/v1/sources/:name/versions/:version', ({ params }) =>
    notFound(String(params.name)),
  ),
  // A source the list doesn't carry is read by name for its current version.
  http.get('/api/v1/sources/:name', ({ params }) =>
    notFound(String(params.name)),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  searchParamsRef.current = new URLSearchParams();
});
afterAll(() => server.close());

const builder = buildTestWrapper().withReactQuery();
const { wrapper } = builder
  .withListSourcesProvider()
  .withWrapper(({ children }) => (
    <SourceDetailsProvider>{children}</SourceDetailsProvider>
  ));

describe('ViewSourceDetail', () => {
  it('asks for a pick, not for `main`, when the engine has no main source', async () => {
    render(<ViewSourceDetail />, { wrapper });

    expect(await screen.findByText('No source selected')).toBeInTheDocument();
    expect(screen.queryByText('Source main not found')).not.toBeInTheDocument();
  });

  it('still says so when a source the reader named is not there', async () => {
    searchParamsRef.current = new URLSearchParams('source_name=ghost');
    render(<ViewSourceDetail />, { wrapper });

    expect(
      await screen.findByText('Source ghost not found'),
    ).toBeInTheDocument();
    expect(screen.queryByText('No source selected')).not.toBeInTheDocument();
  });

  it.each([403, 404])(
    'asks the engine once for a %i on a named source',
    async (status) => {
      let calls = 0;
      server.use(
        http.get('/api/v1/sources/:name/versions/:version', () => {
          calls += 1;
          return HttpResponse.json(
            { title: 'Error', code: 'refused', detail: 'the engine said no' },
            { status },
          );
        }),
      );
      searchParamsRef.current = new URLSearchParams('source_name=okta');
      render(<ViewSourceDetail />, { wrapper });

      expect(await screen.findByText('the engine said no')).toBeInTheDocument();
      expect(calls).toBe(1);
    },
  );

  const answersOkta = (current: string, asked: string[] = []) =>
    server.use(
      http.get('/api/v1/sources/:name/versions/:version', ({ params }) => {
        asked.push(String(params.version));
        return HttpResponse.json({
          source: 'okta',
          resource_type: 'custom',
          display_name: 'Okta',
          enabled: true,
          current,
          deployed_version: '1.0.0',
          selected: '1.0.0',
          versions: ['1.0.0', current],
        });
      }),
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ user_id: 'admin', roles: [], permissions: ['*'] }),
      ),
    );

  /** `okta` at whatever `current` holds, with no answer for a version in `unanswered`. */
  const publishesOkta = (unanswered: string[] = []) => {
    const published = { current: '1.0.0', asked: [] as string[] };
    server.use(
      http.get('/api/v1/sources', () =>
        HttpResponse.json({
          items: [
            {
              name: 'okta',
              current: published.current,
              versions: [published.current],
            },
          ],
          objects: { items: [], children: {} },
          total_size: 1,
          next_page_token: null,
        }),
      ),
      http.get(
        '/api/v1/sources/:name/versions/:version',
        async ({ params }) => {
          const version = String(params.version);
          published.asked.push(version);
          if (unanswered.includes(version)) await new Promise(() => {});
          return HttpResponse.json({
            source: 'okta',
            resource_type: 'custom',
            display_name: 'Okta',
            description: 'as opened',
            enabled: true,
            current: version,
            deployed_version: '1.0.0',
            selected: version,
            versions: [version],
            version: { origin: 'receiver', header: null, schema: {} },
          });
        },
      ),
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ user_id: 'admin', roles: [], permissions: ['*'] }),
      ),
    );
    return published;
  };

  it('keeps the tabs on the version shown while a newer one is read', async () => {
    const published = publishesOkta(['2.0.0']);
    searchParamsRef.current = new URLSearchParams('source_name=okta');
    render(<ViewSourceDetail />, { wrapper });
    expect(await screen.findByText('tabs on 1.0.0')).toBeInTheDocument();

    published.current = '2.0.0';
    void builder.queryClient?.refetchQueries();
    await waitFor(() => expect(published.asked).toContain('2.0.0'));

    expect(screen.getByText('tabs on 1.0.0')).toBeInTheDocument();
  });

  it('keeps an open edit while a newer version is published', async () => {
    const user = userEvent.setup();
    const published = publishesOkta();
    searchParamsRef.current = new URLSearchParams('source_name=okta');
    render(<ViewSourceDetail />, { wrapper });
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('button', { name: 'Edit Source' }),
    );
    const description = await screen.findByLabelText(
      /^Description/,
      {},
      { timeout: 15_000 },
    );
    await user.type(description, ' and typed');

    published.current = '2.0.0';
    await builder.queryClient?.refetchQueries();
    await waitFor(() => expect(published.asked).toContain('2.0.0'));
    await waitFor(() => expect(builder.queryClient?.isFetching()).toBe(0));

    expect(screen.getByLabelText(/^Description/)).toHaveValue(
      'as opened and typed',
    );
  }, 30_000);

  it('keeps the page and shuts its actions when a later read fails', async () => {
    answersOkta('1.0.0');
    searchParamsRef.current = new URLSearchParams('source_name=okta');
    render(<ViewSourceDetail />, { wrapper });
    const actions = await screen.findByRole('button', { name: 'Actions' });

    server.use(
      http.get('/api/v1/sources/:name/versions/:version', () =>
        HttpResponse.json(
          { title: 'Error', code: 'down', detail: 'the engine is down' },
          { status: 503 },
        ),
      ),
    );
    await builder.queryClient?.refetchQueries();

    expect(await screen.findByText('the engine is down')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Source Configuration/ }),
    ).toBeInTheDocument();
    expect(actions).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Enabled' }),
    ).not.toBeInTheDocument();
  });

  it('clones the version on screen, not the working copy', async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    answersOkta('2.0.0', asked);
    searchParamsRef.current = new URLSearchParams(
      'source_name=okta&source_version=1.0.0',
    );
    render(<ViewSourceDetail />, { wrapper });

    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('button', { name: 'Clone Source' }),
    );

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(asked).not.toContain('2.0.0');
  });

  it('renders a source whose detail carries no version', async () => {
    server.use(
      http.get('/api/v1/sources/:name/versions/:version', () =>
        HttpResponse.json({
          source: 'okta',
          display_name: 'Okta',
          enabled: true,
          current: '1.0.0',
          deployed_version: '1.0.0',
          selected: '1.0.0',
          versions: ['1.0.0'],
        }),
      ),
      http.get('/api/v1/auth/me', () =>
        HttpResponse.json({ user_id: 'admin', roles: [], permissions: [] }),
      ),
    );
    searchParamsRef.current = new URLSearchParams('source_name=okta');
    render(<ViewSourceDetail />, { wrapper });

    expect(
      await screen.findByRole('heading', { name: /Source Configuration/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Header:/)).not.toBeInTheDocument();
  });
});
