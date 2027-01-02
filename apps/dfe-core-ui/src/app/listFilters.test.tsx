import {
  ListFieldMapsProvider,
  useListFieldMapsContext,
} from '@/core/contexts/ListFieldMapsContext';
import {
  ListRulesProvider,
  useListRulesContext,
} from '@/core/contexts/ListRulesContext';
import {
  ListSchemasProvider,
  useListSchemasContext,
} from '@/core/contexts/ListSchemasContext';
import { useFetchFieldMapDetail } from '@/core/hooks/useFetchFieldMapDetail';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import {
  ListHuntsProvider,
  useListHuntsContext,
} from '@/Hunts/contexts/ListHuntsContext';
import { useFetchHuntDetail } from '@/Hunts/hooks/useFetchHuntDetail';
import { useFetchRuleDetail } from '@/Rules/hooks/useFetchRuleDetail';
import {
  ListRulesProvider as ListRulesV2Provider,
  useListRulesContext as useListRulesV2Context,
} from '@/RulesV2/contexts/ListRulesContextV2';
import { useFetchRuleDetail as useFetchRuleV2Detail } from '@/RulesV2/hooks/useFetchRuleDetail';
import { useFetchInfiniteFilteredSchemaDetailColumns } from '@/Schemas/hooks/useFetchInfiniteSchemaDetailColumns';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { type FC, type ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

// One object for every render, as Next.js gives: an effect reads it.
const searchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => '/list',
}));

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const { wrapper: queryWrapper } = buildTestWrapper().withReactQuery();

type Provider = FC<{ children: ReactNode }>;

const SchemasProvider: Provider = ({ children }) => (
  <ListSchemasProvider schemaTypes={['meta']}>{children}</ListSchemasProvider>
);

describe.each<{
  list: string;
  Provider: Provider;
  useOpen: () => {
    filter: (filters: { search: string }) => void;
    item: unknown;
  };
}>([
  {
    list: 'hunt',
    Provider: ListHuntsProvider,
    useOpen: () => ({
      filter: useListHuntsContext().setFilters,
      item: useFetchHuntDetail({ name: 'open-one' }).data,
    }),
  },
  {
    list: 'field map',
    Provider: ListFieldMapsProvider,
    useOpen: () => ({
      filter: useListFieldMapsContext().setFilters,
      item: useFetchFieldMapDetail({ standard: 'ecs', source: 'open-one' })
        .data,
    }),
  },
  {
    list: 'rule',
    Provider: ListRulesProvider,
    useOpen: () => ({
      filter: useListRulesContext().setFilters,
      item: useFetchRuleDetail({ name: 'open-one' }).data,
    }),
  },
  {
    list: 'rule v2',
    Provider: ListRulesV2Provider,
    useOpen: () => ({
      filter: useListRulesV2Context().setFilters,
      item: useFetchRuleV2Detail({ name: 'open-one' }).data,
    }),
  },
  {
    list: 'schema',
    Provider: SchemasProvider,
    useOpen: () => ({
      filter: useListSchemasContext().setFilters,
      item: useFetchInfiniteFilteredSchemaDetailColumns({
        schema_path: 'open-one',
        version: '1',
      }).data,
    }),
  },
])('filtering the $list list', ({ Provider, useOpen }) => {
  it('goes on reading the open one', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let asked = false;
    server.use(
      http.get('*', async ({ request }) => {
        if (!new URL(request.url).pathname.includes('/open-one')) {
          return HttpResponse.json({ items: [], total_size: 0 });
        }
        asked = true;
        await held;
        return HttpResponse.json({ name: 'open-one' });
      }),
    );
    const { result } = renderHook(useOpen, {
      wrapper: ({ children }) =>
        queryWrapper({ children: <Provider>{children}</Provider> }),
    });
    await waitFor(() => expect(asked).toBe(true));

    act(() => result.current.filter({ search: 'x' }));
    answer();

    await waitFor(() =>
      expect(result.current.item).toMatchObject({ name: 'open-one' }),
    );
  });
});
