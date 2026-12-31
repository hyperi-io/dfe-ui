import { useAuthStore } from '@/core/stores/authStore';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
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
    ['a sign-out', 'alice', null, false],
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
    expect(refreshAuth).toHaveBeenCalledTimes(!kept && to !== null ? 1 : 0);
  });
});
