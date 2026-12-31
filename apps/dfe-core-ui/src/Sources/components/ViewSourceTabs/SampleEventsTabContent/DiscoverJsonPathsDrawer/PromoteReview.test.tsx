import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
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
import { CreateSchema } from './MainSourcePromoteWizard/DiscoverPromoteStep/CreateSchema';
import { NonMainSourcePromoteWizard } from './NonMainSourcePromoteWizard';

const done = vi.fn();
const form = vi.hoisted(() => ({
  schema_type: 'meta',
  path: 'network',
  name: 'dns',
  version: '1.0.0',
  type: 'model',
  description: 'DNS queries',
  select: [{ name: 'timestamp' }],
}));

// The forms need column tables, and only what they submit matters here.
vi.mock('@/core/contexts/CreateSchemaReviewContext', () => ({
  useCreateSchemaReviewContext: () => ({
    isReviewing: true,
    buttonLabel: 'Save schema',
    reviewValues: form,
    handleReview: () => {},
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
vi.mock('@/Sources/contexts/ListSourcesContext', () => ({
  useListSourcesContext: () => ({
    selectedSourceName: 'okta',
    selectedSourceVersion: '1.0.0',
  }),
}));
vi.mock(
  '@/Sources/components/ViewSourceTabs/contexts/PromoteRows.context',
  () => ({
    usePromoteRowsContext: () => ({ handleClearFieldsToPromote: () => {} }),
  }),
);
vi.mock('./NonMainSourcePromoteWizard/DiscoverJsonPathsDetails', () => ({
  DiscoverJsonPathsDetails: ({
    onSuccess,
  }: {
    onSuccess: (response: object) => void;
  }) => (
    <button type="button" onClick={() => onSuccess({ results: [] })}>
      Preview
    </button>
  ),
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

describe('a promotion wizard write held for review', () => {
  it.each([
    {
      write: 'wizard create',
      element: (
        <CreateSchema
          jsonPaths={{ data: undefined, isLoading: false, error: null }}
          onSuccess={done}
        />
      ),
      presses: ['Save schema'],
      title: 'meta/network/dns was sent for review',
      detail: 'The schema exists once a reviewer accepts it.',
    },
    {
      write: 'field promotion',
      element: <NonMainSourcePromoteWizard isWriting={false} />,
      presses: ['Preview', 'Promote Fields'],
      title: 'okta is waiting for review',
      detail:
        'Saved for review. The source keeps the schema it had until a reviewer accepts it.',
    },
  ])(
    'says a $write is waiting and treats nothing as done',
    async ({ element, presses, title, detail }) => {
      server.use(
        http.post('/api/v1/schemas/*', () =>
          HttpResponse.json({ ...SCHEMA, results: [] }, { headers: HELD }),
        ),
      );
      const user = userEvent.setup();
      render(element, { wrapper });

      for (const name of presses) {
        await user.click(await screen.findByRole('button', { name }));
      }

      expect(
        await screen.findByText(title, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByText(detail)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
      expect(done).not.toHaveBeenCalled();
      expect(screen.queryByText(/successfully/)).toBeNull();
    },
  );
});
