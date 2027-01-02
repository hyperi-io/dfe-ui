import type {
  InfiniteData,
  QueryClient,
  QueryKey,
} from '@tanstack/react-query';

/** The most items the engine returns in one page. A request above it is cut to it. */
export const MAX_PAGE_SIZE = 1000;

type Page<T> = {
  items: T[];
  next_page_token?: string | null;
};

/** The token for the next page, or undefined at the end of the list (`||`, so an empty token stops it too). */
export const getNextPageToken = (
  page: Pick<Page<unknown>, 'next_page_token'>,
) => page.next_page_token || undefined;

/** A numbered pager's total, where without one the next page token alone says there is more. */
export const toPagerTotal = (
  {
    total_size,
    next_page_token,
    items,
  }: Page<unknown> & { total_size?: number | null },
  page: number,
  pageSize: number,
) =>
  total_size ??
  (next_page_token
    ? page * pageSize + 1
    : (page - 1) * pageSize + items.length);

/**
 * The engine's `order_by` for a column and direction: `name`, or `name desc`.
 * `F` is the list's `<OperationId>OrderField` type from the engine spec, so a
 * field the engine does not sort that list by fails `tsc` at the call.
 */
export const toOrderBy = <F extends string>(
  sortBy?: F | null,
  sortOrder?: string | null,
): string | undefined =>
  sortBy ? (sortOrder === 'desc' ? `${sortBy} desc` : sortBy) : undefined;

const isPagedList = (
  data: unknown,
): data is InfiniteData<Page<{ name?: unknown }>> =>
  typeof data === 'object' &&
  data !== null &&
  Array.isArray((data as { pages?: unknown }).pages) &&
  (data as { pages: unknown[] }).pages.every(
    (page) =>
      typeof page === 'object' &&
      page !== null &&
      Array.isArray((page as { items?: unknown }).items),
  );

/** Drops a deleted item from every cached paged list under `queryKey`, so nothing selects it before the refetch lands. */
export const removeFromPagedLists = (
  queryClient: QueryClient,
  queryKey: QueryKey,
  name: string,
) =>
  queryClient.setQueriesData<unknown>({ queryKey }, (data: unknown) =>
    isPagedList(data)
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.filter((item) => item.name !== name),
          })),
        }
      : data,
  );

/** Every item of a list, read page by page until the engine returns no `next_page_token`. */
export async function fetchAllPages<T>(
  fetchPage: (pageToken?: string) => Promise<Page<T>>,
): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;
  do {
    const page = await fetchPage(pageToken);
    items.push(...page.items);
    pageToken = getNextPageToken(page);
  } while (pageToken);
  return items;
}
