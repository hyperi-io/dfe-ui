import { skipToken, useQuery, type QueryClient } from '@tanstack/react-query';

/** What a write changed: a group, or an item for one source and org or for all. */
export interface Saved {
  group?: string;
  deleted?: boolean;
  /** Sent for review, so the lists read as they did. */
  held?: boolean;
  feed?: string;
  item?: string;
  source?: string;
  org?: string;
}

type Mark = Saved & { at: number };

/** A write not yet read back, `unread` once a read after it has failed. */
export type Waiting = Mark & { unread: boolean };

// Not in QUERY_KEYS, whose every entry is an engine endpoint.
const MARKS = ['rule-feeds-saved'];

export const markSaved = (queryClient: QueryClient, saved: Saved) =>
  queryClient.setQueryData<Mark[]>(MARKS, (marks = []) => [
    ...marks,
    { ...saved, at: Date.now() },
  ]);

interface Read {
  dataUpdatedAt: number;
  errorUpdatedAt: number;
}

/** The writes made since any of `reads` last arrived. */
export const useSavedSince = (...reads: Read[]): Waiting[] => {
  const { data = [] } = useQuery<Mark[]>({
    queryKey: MARKS,
    queryFn: skipToken,
  });
  // A read that has shown nothing yet can't be out of date.
  const readAt = Math.min(
    ...reads.map((read) => read.dataUpdatedAt || Infinity),
  );
  return data
    .filter(({ at }) => at > readAt)
    .map((mark) => ({
      ...mark,
      unread: reads.some(
        (read) => read.errorUpdatedAt > Math.max(mark.at, read.dataUpdatedAt),
      ),
    }));
};

/** The latest of `marks` that changed this item here, or everywhere it runs. */
export const markFor = (
  marks: Waiting[],
  { feed, item, source, org }: Saved,
): Waiting | undefined =>
  marks.findLast(
    (mark) =>
      mark.feed === feed &&
      mark.item === item &&
      (!mark.org || (mark.org === org && mark.source === source)),
  );
