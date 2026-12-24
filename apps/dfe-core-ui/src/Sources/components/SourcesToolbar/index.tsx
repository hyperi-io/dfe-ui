'use client';

import { Toolbar } from '@/core/components/Toolbar';
import { cn } from '@/core/utils/style';
import { AddFromCatalogueDrawer } from '@/Sources/components/AddFromCatalogueDrawer';
import { CreateSourceDrawer } from '@/Sources/components/CreateSourceDrawer';
import { ListSourcesProvider } from '@/Sources/contexts/ListSourcesContext';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const SourcesToolbar = () => {
  const pathname = usePathname();
  const routes = [
    {
      path: '/sources',
      label: 'Sources',
      disabled: false,
    },
    {
      path: '/sources/ingest-procedures',
      label: 'Ingest Procedures',
      disabled: false,
    },
  ];

  const isSelected = (path: string) => pathname === path;

  return (
    <ListSourcesProvider defaultFilters={{}}>
      <Toolbar className="flex-wrap gap-2">
        <nav className="flex grow gap-x-6">
          {routes.map((route) => (
            <Link
              className={cn(
                !isSelected(route.path) &&
                  'text-foreground! dark:text-dark-foreground! hover:text-tertiary!',
                isSelected(route.path) && 'text-tertiary! font-semibold',
              )}
              key={route.path}
              href={route.path}
              {...(route.disabled
                ? { 'aria-disabled': true, onClick: (e) => e.preventDefault() }
                : {})}
            >
              {route.label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap gap-2">
          <AddFromCatalogueDrawer />
          <CreateSourceDrawer />
        </div>
      </Toolbar>
    </ListSourcesProvider>
  );
};
