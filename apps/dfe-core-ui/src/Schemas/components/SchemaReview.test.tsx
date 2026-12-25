import { CreateSchemaDrawer } from '@/core/components/CreateSchemaDrawer';
import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { CloneSchemaModal } from '@/Schemas/components/CloneSchemaModal';
import { CreateDerivedSchemaDrawer } from '@/Schemas/components/CreateDerivedSchemaDrawer';
import { CreateSchemaVersionDrawer } from '@/Schemas/components/CreateSchemaVersionDrawer';
import { DeleteSchemaModal } from '@/Schemas/components/DeleteSchemaModal';
import { DeleteSchemaVersionModal } from '@/Schemas/components/DeleteSchemaVersionModal';
import { UpdateCurrentVersionSelect } from '@/Schemas/components/ListSchemaDetail/UpdateCurrentVersionSelect';
import { UpdateVersionSummaryInput } from '@/Schemas/components/ListSchemaDetail/UpdateVersionSummaryInput';
import { render, screen } from '@testing-library/react';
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

const nav = vi.hoisted(() => ({ select: vi.fn(), done: vi.fn() }));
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
    setSelectedSchema: nav.select,
    selectedSchemaPath: 'meta/network/dns',
    selectedSchemaVersion: '1.0.0',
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
    data: { items: [{ name: 'timestamp', type: 'DateTime' }] },
    isLoading: false,
    isError: false,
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
