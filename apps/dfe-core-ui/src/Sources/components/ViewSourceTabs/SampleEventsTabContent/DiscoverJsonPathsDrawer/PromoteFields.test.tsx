import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  PromoteRowsProvider,
  usePromoteRowsContext,
} from '@/Sources/components/ViewSourceTabs/contexts/PromoteRows.context';
import { SampleEventsTabContent } from '@/Sources/components/ViewSourceTabs/SampleEventsTabContent';
import { SourceDetailsProvider } from '@/Sources/contexts/SourceDetailsContext';
import { useMutation } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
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

const neverAnswers = () => new Promise<never>(() => {});

const Elsewhere = () => {
  const { mutate } = useMutation({ mutationFn: neverAnswers });
  return (
    <button type="button" onClick={() => mutate()}>
      Write elsewhere
    </button>
  );
};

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

const wrapperFor = () =>
  buildTestWrapper()
    .withTheme()
    .withReactQuery()
    .withListSourcesProvider()
    .withWrapper(({ children }) => <App>{children}</App>);
const { wrapper } = wrapperFor();

const pageFor = (source: string) => (
  <SourceDetailsProvider>
    <PromoteRowsProvider source_name={source} version="1.0.0">
      <Pick />
      <Elsewhere />
      <SampleEventsTabContent />
    </PromoteRowsProvider>
  </SourceDetailsProvider>
);
const page = pageFor('okta');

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
afterEach(() => {
  server.resetHandlers();
  search.set('source_name', 'okta');
});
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

      // In the drawer and in a notice that outlasts it.
      await waitFor(() => expect(screen.getAllByText(title)).toHaveLength(2));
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

// Which reads fail, and the paths the engine finds beside the picked ones.
const reads = { samples: false, paths: false, extra: [] as string[] };
const DOWN = () =>
  HttpResponse.json({ detail: 'the engine is down' }, { status: 500 });

const mainEngine = () => [
  ...['/api/v1/sources/main', '/api/v1/sources/main/versions/1.0.0'].map(
    (url) =>
      http.get(url, () =>
        HttpResponse.json({
          source: 'main',
          deployed_version: '1.0.0',
          version: {},
        }),
      ),
  ),
  http.get('/api/v1/schemas/:source/sample-rows', () =>
    reads.samples
      ? DOWN()
      : HttpResponse.json({ rows: [], columns: [], promoted: [] }),
  ),
  http.get('/api/v1/schemas/:source/json-paths', ({ request }) => {
    const paths = new URL(request.url).searchParams.get('paths') ?? '';
    return reads.paths
      ? DOWN()
      : HttpResponse.json({
          paths: [...paths.split(','), ...reads.extra].map((path) => ({
            path,
            column: { name: path, type: 'String' },
          })),
        });
  }),
];

const openWizard = async (source: string) => {
  Object.assign(reads, { samples: false, paths: false, extra: [] });
  search.set('source_name', source);
  server.use(...engine([]));
  server.use(...mainEngine());
  const client = wrapperFor();
  const user = userEvent.setup();
  render(pageFor(source), { wrapper: client.wrapper });
  await user.click(await screen.findByRole('button', { name: 'Pick fields' }));
  await user.click(
    await screen.findByRole('button', { name: 'Promote Fields' }),
  );
  const refetch = () => client.queryClient?.invalidateQueries();
  return { user, refetch };
};

type User = ReturnType<typeof userEvent.setup>;

const startSchema = async (user: User) => {
  await user.click(
    await screen.findByRole('button', { name: 'Create Schema' }),
  );
  await user.type(
    await screen.findByRole('textbox', { name: /Path/ }),
    'network',
  );
};

describe('a read that fails after it worked', () => {
  it.each([
    {
      read: 'sample rows',
      source: 'okta',
      title: 'Could not refresh sample events',
      write: 'Promote Fields',
    },
    {
      read: 'JSON paths of a source',
      source: 'okta',
      title: 'Could not refresh the JSON paths',
      write: 'Test Promote',
    },
    {
      read: 'JSON paths of main',
      source: 'main',
      title: 'Could not refresh the JSON paths',
      write: 'Create Schema',
    },
  ])(
    'keeps the wizard, says so and turns writes off: $read',
    async ({ read, source, title, write }) => {
      const { refetch } = await openWizard(source);
      await screen.findByRole('button', { name: write, hidden: true });

      reads.samples = read === 'sample rows';
      reads.paths = !reads.samples;
      await refetch();

      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      const buttons = screen.getAllByRole('button', {
        name: write,
        hidden: true,
      });
      expect(buttons[0]).toBeDisabled();
    },
    20_000,
  );
});

describe('a schema being written from main', () => {
  it('does not wait on a write started before the drawer opened', async () => {
    server.use(...engine([]));
    server.use(...mainEngine());
    Object.assign(reads, { samples: false, paths: false, extra: [] });
    search.set('source_name', 'main');
    const user = userEvent.setup();
    render(pageFor('main'), { wrapper: wrapperFor().wrapper });
    await user.click(
      await screen.findByRole('button', { name: 'Pick fields' }),
    );
    await user.click(screen.getByRole('button', { name: 'Write elsewhere' }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await user.click(
      await screen.findByRole('button', { name: 'Promote Fields' }),
    );

    const drawer = await screen.findByRole('dialog', {
      name: 'Promote Fields',
    });
    await user.click(
      drawer.querySelector('[data-drawer-close]') as HTMLElement,
    );
    await waitFor(() =>
      expect(document.querySelector('.ant-drawer-open')).toBeNull(),
    );
  }, 20_000);

  it('keeps what was typed when discovery finds more paths', async () => {
    const { user, refetch } = await openWizard('main');
    await startSchema(user);

    reads.extra = ['source.ip'];
    await act(async () => {
      await refetch();
      // The query hands its new answer to the page on the next tick.
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(screen.getByRole('textbox', { name: /Path/ })).toHaveValue(
      'network',
    );
  }, 20_000);

  it('can be taken back from review, and holds its drawer while it is created', async () => {
    const created = vi.fn();
    let release = () => {};
    const { user } = await openWizard('main');
    server.use(
      http.post('/api/v1/schemas/*', async () => {
        created();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json({ path: 'meta/network/dns' });
      }),
    );
    await startSchema(user);
    await user.type(screen.getByRole('textbox', { name: /Name/ }), 'dns');
    await user.type(
      screen.getByRole('textbox', { name: /Description/ }),
      'DNS queries',
    );
    const review = () =>
      user.click(screen.getByRole('button', { name: 'Review Schema Version' }));

    await review();
    await user.click(
      (await screen.findAllByRole('button', { name: /Back/ }))[0],
    );
    expect(screen.getByRole('textbox', { name: /Path/ })).toHaveValue(
      'network',
    );

    await review();
    await user.click(
      await screen.findByRole('button', { name: 'Create Schema' }),
    );
    await waitFor(() => expect(created).toHaveBeenCalled());

    for (const back of screen.getAllByRole('button', { name: /Back/ })) {
      expect(back).toBeDisabled();
    }
    expect(
      screen.getByRole('button', { name: /Create Schema/ }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    release();
    expect(await screen.findByText('Schema Created:')).toBeInTheDocument();
    expect(created).toHaveBeenCalledOnce();
  }, 30_000);
});
