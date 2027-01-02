import { CreateSchemaDrawer } from '@/core/components/CreateSchemaDrawer';
import {
  ADMIN_MOCKED_RESPONSE,
  server,
} from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CloneSchemaModal } from '@/Schemas/components/CloneSchemaModal';
import { CreateDerivedSchemaDrawer } from '@/Schemas/components/CreateDerivedSchemaDrawer';
import { CreateSchemaVersionDrawer } from '@/Schemas/components/CreateSchemaVersionDrawer';
import { DeleteSchemaModal } from '@/Schemas/components/DeleteSchemaModal';
import { DeleteSchemaVersionModal } from '@/Schemas/components/DeleteSchemaVersionModal';
import { ListSchemaDetail } from '@/Schemas/components/ListSchemaDetail';
import { UpdateCurrentVersionSelect } from '@/Schemas/components/ListSchemaDetail/UpdateCurrentVersionSelect';
import { UpdateVersionSummaryInput } from '@/Schemas/components/ListSchemaDetail/UpdateVersionSummaryInput';
import { ViewSchemaDetails } from '@/Schemas/components/ListSchemaDetail/ViewSchemaDetails';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const nav = vi.hoisted(() => ({
  select: vi.fn(),
  done: vi.fn(),
  version: '1.0.0',
  readError: null as Error | null,
}));
const form = vi.hoisted(() => ({
  schema_type: 'meta',
  path: 'network',
  name: 'dns',
  version: '1.0.0',
  type: 'model',
  description: 'DNS queries',
  base: 'meta/network/flow',
  base_version: '1.0.0',
  select: [{ name: 'timestamp' }],
}));

vi.mock('@/core/contexts/ListSchemasContext', () => ({
  useListSchemasContext: () => ({
    data: {
      items: [
        { name: 'meta/network/dns', current: '1.0.0' },
        { name: 'meta/network/flow', current: '3.0.0' },
      ],
    },
    setSelectedSchema: nav.select,
    selectedSchemaPath: 'meta/network/dns',
    selectedSchemaVersion: nav.version,
  }),
  ListSchemasProvider: ({ children }: { children: ReactNode }) => children,
}));
// The forms need column tables, and only what they submit matters here.
vi.mock('@/core/contexts/CreateSchemaReviewContext', () => ({
  useCreateSchemaReviewContext: () => ({
    drawerTitle: 'Add Schema',
    isReviewing: true,
    buttonLabel: 'Save schema',
    reviewValues: form,
    handleReview: () => {},
    handleReset: () => {},
    setFormErrorMessage: () => {},
  }),
  CreateSchemaReviewProvider: ({ children }: { children: ReactNode }) =>
    children,
}));
vi.mock('@/core/components/CreateSchemaForm', () => ({
  CreateSchemaForm: () => null,
}));
vi.mock('@/core/components/ReviewCreateSchemaForm', () => ({
  ReviewCreateSchemaForm: ({
    onFinish,
  }: {
    onFinish: (values: object) => void;
  }) => (
    <button type="button" onClick={() => onFinish(form)}>
      Save schema
    </button>
  ),
}));
vi.mock(
  '@/Schemas/components/CreateDerivedSchemaDrawer/CreateDerivedSchemaForm',
  () => ({
    CreateDerivedSchemaForm: ({
      onFinish,
    }: {
      onFinish: (values: object) => void;
    }) => (
      <button type="button" onClick={() => onFinish(form)}>
        Save schema
      </button>
    ),
  }),
);
vi.mock('@/Schemas/hooks/useFetchInfiniteSchemaDetailColumns', () => ({
  useFetchInfiniteFilteredSchemaDetailColumns: () => ({
    data: {
      path: 'meta/network/dns',
      current: '1.0.0',
      versions: ['1.0.0'],
      version: { summary: 'DNS' },
      items: [{ name: 'timestamp', type: 'DateTime' }],
    },
    searchableColumnsOptions: [],
    selectedSearchableColumns: [],
    setSelectedSearchableColumns: vi.fn(),
    isLoading: false,
    isError: !!nav.readError,
    error: nav.readError,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

const PR = 'https://github.com/acme/deploy/pull/7';
const HELD = { 'X-DFE-Review-Required': 'true', 'X-DFE-PR-Url': PR };
const SCHEMA = { path: 'meta/network/dns', current: '1.1.0', versions: {} };

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  nav.version = '1.0.0';
  nav.readError = null;
  server.resetHandlers();
  vi.clearAllMocks();
});
afterAll(() => server.close());

const CREATED = 'The schema exists once a reviewer accepts it.';
const SENT = 'meta/network/dns was sent for review';
const CHANGED =
  'The change is saved for review. The schema stays as it was until a reviewer accepts it.';
const TITLE = 'meta/network/dns is waiting for review';

type User = ReturnType<typeof userEvent.setup>;

const buttons =
  (...names: (string | RegExp)[]) =>
  async (user: User) => {
    for (const name of names) {
      await user.click(await screen.findByRole('button', { name }));
    }
  };

/** The inline editors' buttons are icons: edit first, then accept last. */
const inlineEdit = async (user: User) => {
  await user.click(screen.getByRole('button'));
  await user.click(screen.getAllByRole('button').at(-1) as HTMLElement);
};

const writes: {
  write: string;
  element: ReactNode;
  press: (user: User) => Promise<void>;
  title: string;
  detail: string;
}[] = [
  {
    write: 'create',
    element: <CreateSchemaDrawer onSuccess={nav.done} />,
    press: buttons(/Add Schema/, 'Save schema'),
    title: SENT,
    detail: CREATED,
  },
  {
    write: 'derived create',
    element: <CreateDerivedSchemaDrawer onSuccess={nav.done} />,
    press: buttons(/Add Derived Schema/, 'Save schema'),
    title: SENT,
    detail: CREATED,
  },
  {
    write: 'clone',
    element: (
      <CloneSchemaModal
        schema={{ name: 'meta/network/dns' } as never}
        versions={['1.0.0']}
        onSuccess={nav.done}
      />
    ),
    press: buttons('Clone dns', 'Clone'),
    title: SENT,
    detail: CREATED,
  },
  {
    write: 'new version',
    element: <CreateSchemaVersionDrawer />,
    press: buttons(/Add Schema Version/, 'Save schema'),
    title: SENT,
    detail:
      'Saved for review. The schema keeps the versions it had until a reviewer accepts it.',
  },
  {
    write: 'version delete',
    element: (
      <DeleteSchemaVersionModal
        schemaPath="meta/network/dns"
        version="1.0.0"
        onSuccess={nav.done}
      />
    ),
    press: buttons('Delete meta/network/dns', 'Delete'),
    title: 'meta/network/dns 1.0.0 is waiting for review',
    detail:
      'The delete is saved for review. The version stays until a reviewer accepts it.',
  },
  {
    write: 'delete',
    element: (
      <DeleteSchemaModal schemaPath="meta/network/dns" onSuccess={nav.done} />
    ),
    press: buttons('Delete meta/network/dns', 'Delete'),
    title: TITLE,
    detail:
      'The delete is saved for review. The schema stays listed until a reviewer accepts it.',
  },
  {
    write: 'summary change',
    element: (
      <UpdateVersionSummaryInput
        path="meta/network/dns"
        version="1.0.0"
        summary="DNS"
        onSuccess={nav.done}
      />
    ),
    press: inlineEdit,
    title: TITLE,
    detail: CHANGED,
  },
  {
    write: 'current version change',
    element: (
      <UpdateCurrentVersionSelect
        versions={[{ label: '1.0.0', value: '1.0.0' }]}
        path="meta/network/dns"
        currentVersion="1.0.0"
        onSuccess={nav.done}
      />
    ),
    press: inlineEdit,
    title: TITLE,
    detail: CHANGED,
  },
];

describe('a schema write held for review', () => {
  it.each(writes)(
    'says a $write is held and treats nothing as done',
    async ({ element, press, title, detail }) => {
      const answer = () => HttpResponse.json(SCHEMA, { headers: HELD });
      const gone = () => new HttpResponse(null, { status: 204, headers: HELD });
      server.use(
        http.post('/api/v1/schemas/*', answer),
        http.patch('/api/v1/schemas/*', answer),
        http.delete('/api/v1/schemas/*', gone),
      );
      render(element, { wrapper });

      await press(userEvent.setup());

      expect(
        await screen.findByText(title, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      expect(nav.select).not.toHaveBeenCalled();
      expect(nav.done).not.toHaveBeenCalled();
      expect(screen.queryByText(/successfully/)).toBeNull();
    },
  );
});

describe('a schema delete that is applied', () => {
  const removed = () => new HttpResponse(null, { status: 204 });

  it('moves to the next schema and its current version', async () => {
    server.use(http.delete('/api/v1/schemas/*', removed));
    render(<DeleteSchemaModal schemaPath="meta/network/dns" />, { wrapper });

    await buttons('Delete meta/network/dns', 'Delete')(userEvent.setup());

    await waitFor(() =>
      expect(nav.select).toHaveBeenCalledWith({
        schema_path: 'meta/network/flow',
        schema_version: '3.0.0',
      }),
    );
  });

  it.each([
    { version: '1.0.0', cleared: true },
    { version: '2.0.0', cleared: false },
  ])(
    'clears the selection for version $version: $cleared',
    async ({ version, cleared }) => {
      server.use(http.delete('/api/v1/schemas/*', removed));
      render(
        <DeleteSchemaVersionModal
          schemaPath="meta/network/dns"
          version={version}
          onSuccess={nav.done}
        />,
        { wrapper },
      );

      await buttons('Delete meta/network/dns', 'Delete')(userEvent.setup());

      await waitFor(() => expect(nav.done).toHaveBeenCalled());
      expect(nav.select).toHaveBeenCalledTimes(cleared ? 1 : 0);
    },
  );
});

it('does not name the source when a held copy has no path', async () => {
  server.use(
    http.post('/api/v1/schemas/*', () =>
      HttpResponse.json({ current: '1.0.0' }, { headers: HELD }),
    ),
  );
  render(
    <CloneSchemaModal
      schema={{ name: 'meta/network/dns' } as never}
      versions={['1.0.0']}
    />,
    { wrapper },
  );

  await buttons('Clone dns', 'Clone')(userEvent.setup());

  expect(
    await screen.findByText('The copy was sent for review'),
  ).toBeInTheDocument();
});

it.each([
  { permissions: ['schema:write'], enabled: false },
  { permissions: ['schema:read', 'schema:write'], enabled: true },
])(
  'offers a derived schema with $permissions: $enabled',
  async ({ permissions, enabled }) => {
    server.use(
      API_CONFIG_MOCKS.auth.me.get.success({
        mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
      }),
    );
    render(<CreateDerivedSchemaDrawer />, { wrapper });

    const add = await screen.findByRole('button', {
      name: /Add Derived Schema/,
    });
    await waitFor(() =>
      enabled ? expect(add).toBeEnabled() : expect(add).toBeDisabled(),
    );
  },
);

it('drops a current version answer that lands after the editor is gone', async () => {
  let answer = () => {};
  const answered = vi.fn();
  server.use(
    http.patch('/api/v1/schemas/*', async () => {
      await new Promise<void>((resolve) => (answer = resolve));
      answered();
      return HttpResponse.json(SCHEMA);
    }),
  );
  const view = render(
    <UpdateCurrentVersionSelect
      versions={[{ label: '1.0.0', value: '1.0.0' }]}
      path="meta/network/dns"
      currentVersion="1.0.0"
      onSuccess={nav.done}
    />,
    { wrapper },
  );
  await inlineEdit(userEvent.setup());
  await waitFor(() => expect(screen.getAllByRole('button')[0]).toBeDisabled());

  view.rerender(<span>another schema</span>);
  answer();

  await waitFor(() => expect(answered).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(nav.done).not.toHaveBeenCalled();
});

it.each([
  {
    write: 'summary change',
    code: 'change_unconfirmed',
    title: 'meta/network/dns 1.0.0 may not have been saved',
  },
  {
    write: 'current version change',
    code: 'change_unconfirmed',
    title: 'meta/network/dns may not have been saved',
  },
  {
    write: 'summary change',
    code: 'service_unavailable',
    title: 'meta/network/dns 1.0.0 was not saved',
  },
  {
    write: 'current version change',
    code: 'service_unavailable',
    title: 'meta/network/dns was not saved',
  },
])(
  'says what became of a $write answered $code',
  async ({ write, code, title }) => {
    let answer = () => {};
    server.use(
      http.patch('/api/v1/schemas/*', async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        return HttpResponse.json(
          {
            title: 'Service Unavailable',
            code,
            detail: 'try later',
          },
          { status: 503 },
        );
      }),
    );
    const editor = writes.find((entry) => entry.write === write);
    const view = render(editor?.element, { wrapper });
    await inlineEdit(userEvent.setup());
    await waitFor(() =>
      expect(screen.getAllByRole('button')[0]).toBeDisabled(),
    );

    view.rerender(<span>another schema</span>);
    answer();

    expect(await screen.findByText(title)).toBeInTheDocument();
  },
);

describe('the version summary editor', () => {
  const details = (isPlaceholderData = false) => (
    <ViewSchemaDetails
      {...({
        path: 'meta/network/dns',
        current: '1.0.0',
        selected: '1.0.0',
        versions: ['1.0.0', '2.0.0'],
        version: { summary: 'DNS' },
        items: [],
      } as never as Parameters<typeof ViewSchemaDetails>[0])}
      columnFilters={{}}
      columnFilterResetKey={0}
      onColumnFilterChange={vi.fn()}
      onClearAllFilters={vi.fn()}
      isPlaceholderData={isPlaceholderData}
    />
  );
  const edit = () => screen.queryAllByRole('button', { name: 'Edit' });

  it('drops its draft when another version is selected', async () => {
    const user = userEvent.setup();
    const view = render(details(), { wrapper });
    await waitFor(() => expect(edit()).toHaveLength(2));
    await user.click(edit()[1]!);
    await user.type(screen.getByDisplayValue('DNS'), ' draft');

    nav.version = '2.0.0';
    view.rerender(details(true));

    expect(screen.queryByDisplayValue('DNS draft')).toBeNull();
    // What is still shown belongs to the version left behind.
    expect(edit()).toHaveLength(0);
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Add Schema Version/ }),
    ).toBeDisabled();
  });

  it('keeps its draft and shuts the changes when a later read fails', async () => {
    const user = userEvent.setup();
    const view = render(<ListSchemaDetail />, { wrapper });
    await waitFor(() => expect(edit()).toHaveLength(2));
    await user.click(edit()[1]!);
    await user.type(screen.getByDisplayValue('DNS'), ' draft');
    expect(screen.getByText('1 columns')).toBeInTheDocument();

    nav.readError = new Error('the engine is down');
    view.rerender(<ListSchemaDetail />);

    expect(screen.getByText('the engine is down')).toBeInTheDocument();
    expect(screen.getByDisplayValue('DNS draft')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Add Schema Version/ }),
    ).toBeDisabled();
  });

  it('keeps the draft the engine turned down', async () => {
    server.use(
      http.patch('/api/v1/schemas/*', () =>
        HttpResponse.json({ detail: 'summary is too long' }, { status: 422 }),
      ),
    );
    const user = userEvent.setup();
    render(
      <UpdateVersionSummaryInput
        path="meta/network/dns"
        version="1.0.0"
        summary="DNS"
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('button'));
    await user.type(screen.getByDisplayValue('DNS'), ' draft');
    await user.click(screen.getAllByRole('button').at(-1) as HTMLElement);

    expect(await screen.findByText(/summary is too long/)).toBeInTheDocument();
    expect(await screen.findByDisplayValue('DNS draft')).toBeInTheDocument();
  });

  it('cannot be reopened while its write is in flight', async () => {
    server.use(
      http.patch('/api/v1/schemas/*', () => new Promise<never>(() => {})),
    );
    render(
      <UpdateVersionSummaryInput
        path="meta/network/dns"
        version="1.0.0"
        summary="DNS"
      />,
      { wrapper },
    );

    await inlineEdit(userEvent.setup());

    await waitFor(() => expect(edit()[0]).toBeDisabled());
  });
});
