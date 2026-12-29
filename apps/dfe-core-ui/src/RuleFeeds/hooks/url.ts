import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** The tab and the open item, both held in the URL. */
export const useRuleFeedsUrl = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const change = (values: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(values).forEach(([key, value]) => {
      if (value === null) params.delete(key);
      else params.set(key, value);
    });
    router.replace(`${pathname}?${params.toString()}`);
  };

  const feed = searchParams.get('feed');
  const item = searchParams.get('item');

  return {
    tab: searchParams.get('tab'),
    openItem: feed && item ? { feed, item } : null,
    setTab: (tab: string) => change({ tab }),
    showItem: (feed: string, item: string) => change({ feed, item }),
    closeItem: () => change({ feed: null, item: null }),
  };
};
