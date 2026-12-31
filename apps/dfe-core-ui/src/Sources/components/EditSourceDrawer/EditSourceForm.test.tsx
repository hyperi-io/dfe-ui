import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { SourceDetailsProvider } from '@/Sources/contexts/SourceDetailsContext';
import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { TSourceUpdateRequestBody } from '@/Sources/hooks/useUpdateSource/types';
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
import { EditSourceForm } from './EditSourceForm';

// The list provider picks the edited source and version off the URL.
vi.mock('next/navigation', () => {
  const searchParams = new URLSearchParams(
    'source_name=shared-probe&source_version=1.0.0',
  );
  const router = { replace: vi.fn() };
  return {
    useRouter: () => router,
    useSearchParams: () => searchParams,
    usePathname: () => '/sources',
  };
});

// Ace needs a real browser; the fetcher config editor is off this form's path.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => null,
}));

// jsdom has no IntersectionObserver; the source and field-map lists page on one.
class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const storedHeader = { type: 'common-header/timeseries', version: '1.0.0' };
const storedSchema = {
  meta_schema: null,
  meta_schema_version: null,
  ttl_days: 30,
  engine: '',
};

const sharedTableSource: TSourceVersionDetail = {
  source: 'shared-probe',
  resource_type: 'custom',
  display_name: 'Shared Probe',
  description: 'probe',
  enabled: true,
  current: '1.0.0',
  deployed_version: '1.0.0',
  selected: '1.0.0',
  versions: ['1.0.0'],
  state: 'active',
  current_table_topic_type: 'main',
  version: {
    origin: 'receiver',
    date_time: '2026-10-15',
    archive: false,
    header: storedHeader,
    schema: storedSchema,
    match: {
      field: 'data_stream.dataset',
      operator: 'equals',
      value: 'probe.log',
      negate: false,
    },
  },
};

const sentBodies: TSourceUpdateRequestBody[] = [];

const server = setupServer(
  API_CONFIG_MOCKS.auth.me.get.success({
    mockedResponse: ADMIN_MOCKED_RESPONSE,
  }),
  API_CONFIG_MOCKS.sources.default.get.success(),
  API_CONFIG_MOCKS.fieldMaps.default.get.success(),
  API_CONFIG_MOCKS.ingest.compatProfiles.get.success(),
  API_CONFIG_MOCKS.ingest.compat.get.success(),
  API_CONFIG_MOCKS.sources.sourceVersion.get.success({
    mockedResponse: sharedTableSource,
    name: 'shared-probe',
    version: '1.0.0',
  }),
  http.put('/api/v1/sources/shared-probe', async ({ request }) => {
    sentBodies.push((await request.json()) as TSourceUpdateRequestBody);
    return HttpResponse.json({
      source: 'shared-probe',
      message: 'updated',
      current: '1.0.0',
      versions: ['1.0.0'],
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const builder = buildTestWrapper().withTheme().withReactQuery();
const { wrapper } = builder
  .withListSourcesProvider({})
  .withWrapper(({ children }) => (
    <SourceDetailsProvider>{children}</SourceDetailsProvider>
  ));

describe('EditSourceForm', () => {
  it('keeps what was typed when a later read of the source fails', async () => {
    const user = userEvent.setup();
    render(<EditSourceForm />, { wrapper });
    const description = await screen.findByLabelText(
      /^Description/,
      {},
      { timeout: 15_000 },
    );
    await user.type(description, ' two');

    server.use(
      http.get('/api/v1/sources/shared-probe/versions/1.0.0', () =>
        HttpResponse.json(
          { title: 'Error', code: 'down', detail: 'the engine is down' },
          { status: 503 },
        ),
      ),
    );
    await builder.queryClient?.refetchQueries();

    expect(await screen.findByText('the engine is down')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Description/)).toHaveValue('probe two');
    expect(
      screen.getByRole('button', { name: 'Update Source' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
  });

  const fetcherSource: TSourceVersionDetail = {
    ...sharedTableSource,
    version: {
      origin: 'fetcher',
      date_time: '2026-10-15',
      archive: false,
      header: storedHeader,
      schema: storedSchema,
      fetcher: {
        source_type: 'crates_io',
        topic: 'main',
        config: { crates: ['dfe-fetcher'] },
        org: 'acme',
        routes: [
          {
            match: {
              field: 'kind',
              operator: 'equals',
              value: 'audit',
              negate: false,
            },
            source: 'audit',
          },
        ],
        ...{ future_field: 'kept' },
      },
    },
  };
  const derivedSchema = {
    ...storedSchema,
    meta_schema: 'meta_schema/ecs',
    meta_schema_version: '1.0.0',
    derived_schema: 'derived/probe',
    derived_schema_version: '2',
    additional_fields: 'extra/probe',
  };
  const transform = {
    engine: 'vector',
    variant: null,
    config_file: null,
    files: [],
    mode: 'agentless' as const,
    detect: { unmatched: 'stop' as const, fallback: 'other' },
    conf: { threads: 2 },
  };

  it.each<{ name: string; stored: TSourceVersionDetail; sent: object }>([
    {
      name: 'a fetcher with its routes, org and a field the form never heard of',
      stored: fetcherSource,
      sent: { fetcher: fetcherSource.version.fetcher },
    },
    {
      name: 'a dormant source',
      stored: { ...sharedTableSource, enabled: false, state: 'dormant' },
      sent: { enabled: false, state: 'dormant' },
    },
    {
      name: 'the schema and transform settings the form has no control for',
      stored: {
        ...sharedTableSource,
        current_table_topic_type: 'own',
        version: {
          ...sharedTableSource.version,
          schema: derivedSchema,
          transform,
        },
      },
      sent: { schema: derivedSchema, transform },
    },
  ])('sends back unchanged $name', async ({ stored, sent }) => {
    sentBodies.length = 0;
    builder.queryClient?.clear();
    server.use(
      http.get('/api/v1/sources/shared-probe/versions/1.0.0', () =>
        HttpResponse.json(stored),
      ),
    );
    const user = userEvent.setup();
    render(<EditSourceForm />, { wrapper });

    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    await user.click(screen.getByRole('button', { name: 'Update Source' }));

    await waitFor(() => expect(sentBodies).toHaveLength(1), {
      timeout: 10_000,
    });
    expect(sentBodies[0]).toMatchObject(sent);
  });

  it.each<{ name: string; later: Partial<TSourceVersionDetail> }>([
    { name: 'a newer version', later: { current: '2.0.0' } },
    { name: 'an edit in place', later: { description: 'theirs' } },
  ])('saves nothing over $name made since it opened', async ({ later }) => {
    sentBodies.length = 0;
    builder.queryClient?.clear();
    const user = userEvent.setup();
    render(<EditSourceForm />, { wrapper });
    const description = await screen.findByLabelText(
      /^Description/,
      {},
      { timeout: 15_000 },
    );
    await user.type(description, ' two');

    server.use(
      http.get('/api/v1/sources/shared-probe/versions/1.0.0', () =>
        HttpResponse.json({ ...sharedTableSource, ...later }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Update Source' }));

    expect(
      await screen.findByText(/changed since you opened it/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Description/)).toHaveValue('probe two');
    expect(sentBodies).toHaveLength(0);
  });

  it('offers no edit of a version that is not the current one', async () => {
    builder.queryClient?.clear();
    server.use(
      http.get('/api/v1/sources/shared-probe/versions/1.0.0', () =>
        HttpResponse.json({ ...sharedTableSource, current: '2.0.0' }),
      ),
    );
    render(<EditSourceForm />, { wrapper });

    expect(
      await screen.findByText('Version 1.0.0 is not the current one'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Update Source' }),
    ).not.toBeInTheDocument();
  });

  it('saves a shared-table source with the header and schema it stores', async () => {
    sentBodies.length = 0;
    builder.queryClient?.clear();
    const user = userEvent.setup();
    render(<EditSourceForm />, { wrapper });

    await screen.findByLabelText(/^Source Name/, {}, { timeout: 15_000 });
    expect(
      screen.queryByRole('tab', { name: 'Table Settings' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update Source' }));

    await waitFor(() => expect(sentBodies).toHaveLength(1), {
      timeout: 10_000,
    });
    // A body without them reads as a clear to an older engine, and its pins must match the stored ones.
    expect(sentBodies[0]?.header).toEqual(storedHeader);
    expect(sentBodies[0]?.schema).toEqual(storedSchema);
    // One condition saves as the three keys it always has.
    expect(sentBodies[0]?.match).toStrictEqual({
      field: 'data_stream.dataset',
      operator: 'equals',
      value: 'probe.log',
    });
    expect(sentBodies[0]).not.toHaveProperty('when');
  });
});
