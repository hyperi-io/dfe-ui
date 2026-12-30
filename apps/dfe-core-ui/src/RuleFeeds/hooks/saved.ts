import { skipToken, useQuery, type QueryClient } from '@tanstack/react-query';

/** What a write changed: a group, or an item for one source and org or for all. */
export interface Saved {
  group?: string;
  deleted?: boolean;
  feed?: string;
  item?: string;
  source?: string;
  org?: string;
}

type Mark = Saved & { at: number };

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

/** The writes made since any of `reads` last arrived or failed. */
export const useSavedSince = (...reads: Read[]) => {
  const { data = [] } = useQuery<Mark[]>({
    queryKey: MARKS,
    queryFn: skipToken,
  });
  const readAt = Math.min(
    ...reads.map((read) => Math.max(read.dataUpdatedAt, read.errorUpdatedAt)),
  );
  return data.filter(({ at }) => at > readAt);
};

/** Whether one of `marks` changed this item here, or everywhere it runs. */
export const covers = (
  marks: Saved[],
  { feed, item, source, org }: Saved,
): boolean =>
  marks.some(
    (mark) =>
      mark.feed === feed &&
      mark.item === item &&
      (!mark.org || (mark.org === org && mark.source === source)),
  );
