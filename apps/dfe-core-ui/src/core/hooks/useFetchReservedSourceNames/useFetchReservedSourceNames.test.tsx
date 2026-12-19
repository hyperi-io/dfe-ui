import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { useFetchReservedSourceNames } from '.';

const RESERVED_NAMES_URL = '/api/v1/sources/reserved-names';
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const answerWith = (items: string[]) => {
  const reads = { count: 0, pageSizes: [] as (string | null)[] };
  server.use(
    http.get(RESERVED_NAMES_URL, ({ request }) => {
      reads.count += 1;
      reads.pageSizes.push(new URL(request.url).searchParams.get('page_size'));
      return HttpResponse.json({
        items,
        total_size: items.length,
        next_page_token: null,
      });
    }),
  );
  return reads;
};

/** One client for every mount, as the console has, so the cache outlives a form. */
const sharedClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return wrapper;
};

describe('useFetchReservedSourceNames', () => {
  it('returns the names the engine lists, asking for the whole page', async () => {
    const reads = answerWith(['dlq', 'main']);
    const { result } = renderHook(() => useFetchReservedSourceNames(), {
      wrapper: sharedClient(),
    });

    await waitFor(() => expect(result.current.data).toEqual(['dlq', 'main']));
    expect(reads.pageSizes).toEqual(['1000']);
  });

  it('reads the list once however many forms open, because it changes only with an engine release', async () => {
    const reads = answerWith(['dlq']);
    const wrapper = sharedClient();

    const first = renderHook(() => useFetchReservedSourceNames(), { wrapper });
    await waitFor(() => expect(first.result.current.data).toEqual(['dlq']));
    first.unmount();
    const second = renderHook(() => useFetchReservedSourceNames(), { wrapper });

    expect(second.result.current.data).toEqual(['dlq']);
    // A stale entry refetches as the second form mounts, so give it the time to.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(reads.count).toBe(1);
  });

  it('reads nothing while it is off', async () => {
    const reads = answerWith(['dlq']);
    const { result } = renderHook(
      () => useFetchReservedSourceNames({ enabled: false }),
      { wrapper: sharedClient() },
    );

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(result.current.data).toBeUndefined();
    expect(reads.count).toBe(0);
  });
});
