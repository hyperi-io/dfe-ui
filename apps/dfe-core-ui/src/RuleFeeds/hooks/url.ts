import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export interface ItemRef {
  feed: string;
  item: string;
}

/** The tab and the open item, held in the URL. */
export const useRuleFeedsUrl = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const feed = searchParams.get('feed');
  const item = searchParams.get('item');

  const replace = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value === null) params.delete(key);
      else params.set(key, value);
    });
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return {
    tab: searchParams.get('tab'),
    open: feed && item ? { feed, item } : null,
    setTab: (tab: string) => replace({ tab }),
    openItem: (ref: ItemRef) => replace({ feed: ref.feed, item: ref.item }),
    closeItem: () => replace({ feed: null, item: null }),
  };
};
