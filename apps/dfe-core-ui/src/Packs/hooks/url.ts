import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** The open pack, held in the URL. */
export const usePacksUrl = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const replace = (query: string) =>
    router.replace(`${pathname}${query}`, { scroll: false });

  return {
    open: searchParams.get('pack'),
    openPack: (name: string) =>
      replace(`?${new URLSearchParams({ pack: name }).toString()}`),
    closePack: () => replace(''),
  };
};
