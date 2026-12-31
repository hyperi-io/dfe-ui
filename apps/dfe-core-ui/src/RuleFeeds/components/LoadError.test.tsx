import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { pageOf } from '@/core/utils/test-utils/pageOf';
import { problem } from '@/core/utils/test-utils/problem';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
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
import { Groups } from './Groups';

vi.mock('@/core/config/engineTimeout', async (actual) => ({
  ...(await actual<object>()),
  ENGINE_READ_DEADLINE_MS: 1000,
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/rule-feeds',
  useRouter: () => ({ replace: vi.fn() }),
}));

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const me = API_CONFIG_MOCKS.auth.me.get.success({
  mockedResponse: ADMIN_MOCKED_RESPONSE,
});

const renderGroups = () => {
  const { wrapper: Wrapper } = buildTestWrapper().withTheme().withReactQuery();
  render(
    <Wrapper>
      <Groups />
    </Wrapper>,
  );
  return userEvent.setup();
};

describe('LoadError', () => {
  it('says a slow read took too long and reads again when asked', async () => {
    let reads = 0;
    server.use(
      me,
      http.get('/api/v1/rule-groups', async ({ request }) => {
        reads += 1;
        if (reads === 1) await delay('infinite');
        return HttpResponse.json(pageOf([], request));
      }),
    );
    const user = renderGroups();

    expect(
      await screen.findByText(
        'Reading the rule groups took too long',
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/cannot reach/i)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No group yet')).toBeInTheDocument();
  });

  it.each([
    [403, 'forbidden', 'Your role does not allow reading the rule groups', 0],
    [503, 'not_configured', 'Could not read the rule groups', 0],
    [503, 'feeds_loading', 'Could not read the rule groups', 1],
    [500, 'internal', 'Could not read the rule groups', 1],
  ])(
    'offers a retry only where one helps: %s %s',
    async (status, code, title, retries) => {
      server.use(
        me,
        http.get('/api/v1/rule-groups', () =>
          HttpResponse.json(problem(status, code, 'refused'), { status }),
        ),
      );
      renderGroups();

      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(
        screen.queryAllByRole('button', { name: 'Try again' }),
      ).toHaveLength(retries);
    },
  );
});
