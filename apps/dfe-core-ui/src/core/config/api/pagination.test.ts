import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { removeFromPagedLists } from './pagination';

const paged = (...pages: string[][]) => ({
  pages: pages.map((names) => ({
    items: names.map((name) => ({ name })),
    next_page_token: null,
  })),
  pageParams: pages.map(() => undefined),
});

describe('.removeFromPagedLists', () => {
  it.each([
    {
      case: 'from every page of a paged list',
      cached: paged(['a', 'b'], ['c', 'b']),
      left: paged(['a'], ['c']),
    },
    {
      case: 'nothing when the name is absent',
      cached: paged(['a']),
      left: paged(['a']),
    },
    {
      case: 'nothing from a detail under the same key',
      cached: { name: 'b', sql: 'SELECT 1' },
      left: { name: 'b', sql: 'SELECT 1' },
    },
    {
      case: 'nothing from a list that is not paged',
      cached: { items: [{ name: 'b' }] },
      left: { items: [{ name: 'b' }] },
    },
  ])('removes $case', ({ cached, left }) => {
    const client = new QueryClient();
    client.setQueryData(['things', 'filtered'], cached);

    removeFromPagedLists(client, ['things'], 'b');

    expect(client.getQueryData(['things', 'filtered'])).toEqual(left);
  });

  it('leaves queries under other keys alone', () => {
    const client = new QueryClient();
    client.setQueryData(['others'], paged(['b']));

    removeFromPagedLists(client, ['things'], 'b');

    expect(client.getQueryData(['others'])).toEqual(paged(['b']));
  });
});
