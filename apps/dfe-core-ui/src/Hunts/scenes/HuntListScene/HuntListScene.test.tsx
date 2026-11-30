import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import type { THuntListItem } from '@/core/hooks/useFetchInfiniteFilteredHunts/types';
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
import { HuntListScene } from '.';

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

vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.state.params,
  usePathname: () => '/hunts',
}));
vi.mock('@/Hunts/components/ViewHuntDetail', () => ({
  ViewHuntDetail: () => null,
}));
vi.mock('@/Hunts/components/ListHuntsTree', async () => {
  const { HuntList } =
    await import('@/Hunts/components/ListHuntsTree/HuntList');
  return { ListHuntsTree: () => <HuntList /> };
});
vi.mock('@/Hunts/components/ListHuntsTree/EmptyList', () => ({
  EmptyList: () => null,
}));
vi.mock('@/core/hooks/useSetComponentHeight', () => ({
  useSetComponentHeight: () => ({ componentHeight: 600 }),
}));

const hunt = (name: string): THuntListItem => ({
  display_name: name,
  name,
  source_table: 'events',
  target_table: 'alerts',
  customer: 'acme',
  cron: '0 * * * *',
  rules: [],
  running: false,
  too_aggressive: false,
  run_requested: false,
  enabled: true,
  auto_disabled_at: null,
  auto_disabled_reason: '',
  error: '',
});

const listed = { names: ['h_alpha', 'h_bravo'], calls: 0 };
let releaseList: () => void = () => {};
let listGate: Promise<void> = Promise.resolve();

const serveList = () =>
  server.use(
    http.get(API_CONFIG_MOCKS.hunts.default.mockedUrl, async () => {
      listed.calls += 1;
      await listGate;
      return HttpResponse.json({
        items: listed.names.map(hunt),
        total_size: listed.names.length,
        next_page_token: null,
      });
    }),
  );

const renderScene = (client: QueryClient) =>
  render(<HuntListScene />, {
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
  listed.names = ['h_alpha', 'h_bravo'];
  listed.calls = 0;
  listGate = Promise.resolve();
  nav.router.replace.mockClear();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('HuntListScene', () => {
  it('keeps the hunt the URL names when it returns to a cached list', async () => {
    nav.state.params = new URLSearchParams('name=h_bravo');
    serveList();
    const client = newClient();

    const first = renderScene(client);
    expect(await screen.findByText('h_alpha')).toBeInTheDocument();
    first.unmount();

    nav.router.replace.mockClear();
    renderScene(client);
    expect(await screen.findByText('h_alpha')).toBeInTheDocument();
    await waitFor(() => expect(listed.calls).toBe(2));

    expect(nav.router.replace).not.toHaveBeenCalled();
    expect(nav.state.params.get('name')).toBe('h_bravo');
  });

  it('selects the next hunt after deleting the selected first hunt', async () => {
    nav.state.params = new URLSearchParams('name=h_alpha');
    serveList();
    server.use(API_CONFIG_MOCKS.hunts.hunt.delete.success({ name: 'h_alpha' }));
    const user = userEvent.setup();

    renderScene(newClient());
    expect(await screen.findByText('h_alpha')).toBeInTheDocument();

    // Hold the refetch, so only the cached list can answer while it runs.
    listGate = new Promise((resolve) => {
      releaseList = resolve;
    });
    listed.names = ['h_bravo'];
    nav.router.replace.mockClear();

    await user.click(screen.getByRole('button', { name: 'Delete h_alpha' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Delete',
      }),
    );

    await waitFor(() => expect(nav.state.params.get('name')).toBe('h_bravo'));
    expect(screen.queryByText('h_alpha')).not.toBeInTheDocument();

    releaseList();
    await waitFor(() => expect(listed.calls).toBe(2));
    expect(nav.state.params.get('name')).toBe('h_bravo');
    expect(nav.router.replace).not.toHaveBeenCalledWith(
      expect.stringContaining('name=h_alpha'),
    );
  });
});
