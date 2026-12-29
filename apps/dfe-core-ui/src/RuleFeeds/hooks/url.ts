import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** The tab, held in the URL. */
export const useRuleFeedsUrl = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  return {
    tab: searchParams.get('tab'),
    setTab: (tab: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('tab', tab);
      router.replace(`${pathname}?${params.toString()}`);
    },
  };
};
