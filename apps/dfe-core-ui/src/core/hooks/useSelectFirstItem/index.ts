import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Selects `first` while the URL's `param` names no selection.
 *
 * Reads the URL, not the list provider's selection state: on a warm cache this
 * effect runs before the provider copies the URL into that state.
 */
export const useSelectFirstItem = <T>({
  param,
  first,
  select,
}: {
  param: string;
  first: T | undefined;
  select: (item: T) => void;
}) => {
  const searchParams = useSearchParams();
  const hasSelection = Boolean(searchParams.get(param));

  useEffect(() => {
    if (hasSelection || first === undefined) return;
    select(first);
  }, [hasSelection, first, select]);
};

/** The name to select once `name` is deleted: the next item, else the previous one, else none. */
export const nameAfterDelete = (
  items: readonly { name: string }[],
  name: string,
): string | null => {
  const index = items.findIndex((item) => item.name === name);
  if (index === -1) return items[0]?.name ?? null;
  return items[index + 1]?.name ?? items[index - 1]?.name ?? null;
};
