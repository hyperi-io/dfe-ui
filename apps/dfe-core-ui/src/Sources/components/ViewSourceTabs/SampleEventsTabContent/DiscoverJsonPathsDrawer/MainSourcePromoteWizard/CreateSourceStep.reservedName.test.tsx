import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  ownTableHandlers,
  server,
} from '@/Sources/components/CreateUpdateSourceForm/CreateUpdateSourceForm.mocks';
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
import { CreateSourceStep } from './CreateSourceStep';

// The form sits inside the field-maps provider, which reads the URL.
vi.mock('next/navigation', () => {
  const searchParams = new URLSearchParams();
  const router = { replace: vi.fn() };
  return {
    useRouter: () => router,
    useSearchParams: () => searchParams,
    usePathname: () => '/sources',
  };
});

// Ace needs a real browser, and this step never reaches the fetcher editor.
vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => null,
}));

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const testWrapper = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);
const { wrapper } = testWrapper;

describe('CreateSourceStep reserved names', () => {
  it('refuses a name the core schema owns a table of and sends nothing', async () => {
    const user = userEvent.setup();
    const created = vi.fn();
    server.use(
      ...ownTableHandlers,
      API_CONFIG_MOCKS.sources.reservedNames.get.success(),
      http.post('/api/v1/sources', () => {
        created();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    render(<CreateSourceStep schemaPath="meta/okta" onSuccess={vi.fn()} />, {
      wrapper,
    });

    const field = await screen.findByLabelText(
      /^Source Name/,
      {},
      { timeout: 15_000 },
    );
    await waitFor(() =>
      expect(
        testWrapper.queryClient?.getQueryData(
          QUERY_KEYS.sources.reservedNames(),
        ),
      ).toBeDefined(),
    );
    await user.type(field, 'dlq');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(field.closest('.ant-form-item')).toHaveTextContent(
        'dlq is a core table name. Pick another name.',
      ),
    );
    expect(created).not.toHaveBeenCalled();
  });
});
