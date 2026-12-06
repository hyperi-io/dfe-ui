import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import type { TRuleListItem } from '@/core/hooks/useFetchInfiniteFilteredRulesV2/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { RuleV2FeatureOn } from './RuleV2FeatureOn';

// The router writes the URL back, so the provider and the scene read what was selected.
const nav = vi.hoisted(() => {
  const state = { params: new URLSearchParams() };
  return {
    state,
    router: {
      replace: vi.fn((url: string) => {
        state.params = new URLSearchParams(url.split('?')[1] ?? '');
      }),
    },
  };
});

vi.mock('@/core/components/AceEditor', () => ({
  AceEditor: () => null,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.state.params,
  usePathname: () => '/rules',
}));
vi.mock('@/RulesV2/components/ViewRuleDetail', () => ({
  ViewRuleDetail: () => null,
}));
vi.mock('@/RulesV2/components/ListRulesTree', async () => {
  const { RulesList } =
    await import('@/RulesV2/components/ListRulesTree/RulesList');
  return { ListRulesTree: () => <RulesList /> };
});
vi.mock('@/RulesV2/components/ListRulesTree/EmptyList', () => ({
  EmptyList: () => null,
}));
vi.mock('@/core/hooks/useSetComponentHeight', () => ({
  useSetComponentHeight: () => ({ componentHeight: 600 }),
}));

const rule = (name: string): TRuleListItem => ({
  name,
  display_name: name,
  severity: 'low',
  description: '',
  created_at: '',
  associated_hunt_count: 0,
});

const listed = { names: ['r_alpha', 'r_bravo'], calls: 0 };
let releaseList: () => void = () => {};
let listGate: Promise<void> = Promise.resolve();

const serveList = () =>
  server.use(
    http.get(API_CONFIG_MOCKS.rulesV2.default.mockedUrl, async () => {
      listed.calls += 1;
      await listGate;
      return HttpResponse.json({
        items: listed.names.map(rule),
        total_size: listed.names.length,
        next_page_token: null,
      });
    }),
  );

const renderScene = (client: QueryClient) =>
  render(<RuleV2FeatureOn />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <App>{children}</App>
      </QueryClientProvider>
    ),
  });

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  listed.names = ['r_alpha', 'r_bravo'];
  listed.calls = 0;
  listGate = Promise.resolve();
  nav.router.replace.mockClear();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('RuleV2FeatureOn', () => {
  it('keeps the rule the URL names when it returns to a cached list', async () => {
    nav.state.params = new URLSearchParams('name=r_bravo');
    serveList();
    const client = newClient();

    const first = renderScene(client);
    expect(await screen.findByText('r_alpha')).toBeInTheDocument();
    first.unmount();

    nav.router.replace.mockClear();
    renderScene(client);
    expect(await screen.findByText('r_alpha')).toBeInTheDocument();
    await waitFor(() => expect(listed.calls).toBe(2));

    expect(nav.router.replace).not.toHaveBeenCalled();
    expect(nav.state.params.get('name')).toBe('r_bravo');
  });

  it('selects the first rule when the URL names none', async () => {
    nav.state.params = new URLSearchParams();
    serveList();

    renderScene(newClient());

    await waitFor(() => expect(nav.state.params.get('name')).toBe('r_alpha'));
  });

  it('keeps the tab when it selects the first rule', async () => {
    nav.state.params = new URLSearchParams('tab=executions');
    serveList();

    renderScene(newClient());

    await waitFor(() => expect(nav.state.params.get('name')).toBe('r_alpha'));
    expect(nav.state.params.get('tab')).toBe('executions');
  });

  it('selects the next rule after deleting the selected first rule', async () => {
    nav.state.params = new URLSearchParams('name=r_alpha');
    serveList();
    server.use(
      API_CONFIG_MOCKS.rulesV2.rule.delete.success({ name: 'r_alpha' }),
    );
    const user = userEvent.setup();

    renderScene(newClient());
    expect(await screen.findByText('r_alpha')).toBeInTheDocument();

    // Hold the refetch, so only the cached list can answer while it runs.
    listGate = new Promise((resolve) => {
      releaseList = resolve;
    });
    listed.names = ['r_bravo'];
    nav.router.replace.mockClear();

    await user.click(screen.getByRole('button', { name: 'Delete r_alpha' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Delete',
      }),
    );

    await waitFor(() => expect(nav.state.params.get('name')).toBe('r_bravo'));
    expect(screen.queryByText('r_alpha')).not.toBeInTheDocument();

    releaseList();
    await waitFor(() => expect(listed.calls).toBe(2));
    expect(nav.state.params.get('name')).toBe('r_bravo');
    expect(nav.router.replace).not.toHaveBeenCalledWith(
      expect.stringContaining('name=r_alpha'),
    );
  });
});
