import { getCachedSession } from '@/core/auth/cachedSession';
import { useAuthStore } from '@/core/stores/authStore';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SessionAuthBridge } from '.';

const signedIn = vi.hoisted(() => ({ id: null as string | null }));

vi.mock('next-auth/react', () => ({
  useSession: () =>
    signedIn.id === null
      ? { data: null, status: 'unauthenticated' }
      : { data: { user: { id: signedIn.id } }, status: 'authenticated' },
}));

afterEach(() => useAuthStore.getState().reset());

describe('SessionAuthBridge', () => {
  test.each([
    ['the first sign-in', null, 'alice', true],
    ['the same user again', 'alice', 'alice', true],
    ['another user', 'alice', 'bob', false],
    ['a session that reads as none', 'alice', null, true],
  ])('on %s the cache is emptied or kept', (_, from, to, kept) => {
    // The roles of the next user are read at once, which this test leaves unanswered.
    const refreshAuth = vi.fn(async () => undefined);
    useAuthStore.setState({ refreshAuth });
    const client = new QueryClient();
    const tree = () => (
      <QueryClientProvider client={client}>
        <SessionAuthBridge />
      </QueryClientProvider>
    );
    signedIn.id = from;
    const view = render(tree());
    client.setQueryData(['held'], 'rows');

    signedIn.id = to;
    view.rerender(tree());

    expect(client.getQueryData(['held'])).toBe(kept ? 'rows' : undefined);
    expect(refreshAuth).toHaveBeenCalledTimes(kept ? 0 : 1);
    expect(getCachedSession()?.user?.id).toBe(to ?? undefined);
  });

  test('a list on screen is read again as the next user, through a sign-out', async () => {
    useAuthStore.setState({ refreshAuth: async () => undefined });
    const client = new QueryClient();
    const List = () => {
      const { data } = useQuery({
        queryKey: ['rows'],
        queryFn: async () => `rows of ${signedIn.id}`,
        staleTime: Infinity,
      });
      return <p>{data}</p>;
    };
    const tree = () => (
      <QueryClientProvider client={client}>
        <SessionAuthBridge />
        <List />
      </QueryClientProvider>
    );
    signedIn.id = 'alice';
    const view = render(tree());
    await screen.findByText('rows of alice');

    for (const id of [null, 'bob']) {
      signedIn.id = id;
      view.rerender(tree());
    }

    expect(await screen.findByText('rows of bob')).toBeInTheDocument();
  });
});
