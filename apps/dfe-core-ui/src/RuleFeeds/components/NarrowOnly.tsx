import type { ReactNode } from 'react';

/** Stands in for a column which a narrow screen drops, at Ant Design's `lg` of 992px. */
export const NarrowOnly = ({ children }: { children: ReactNode }) => (
  <span className="block text-foreground/60 min-[992px]:hidden dark:text-dark-foreground/60">
    {children}
  </span>
);
