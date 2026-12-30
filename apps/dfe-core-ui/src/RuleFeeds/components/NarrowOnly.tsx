import type { ReactNode } from 'react';

/** Stands in for a column which a narrow screen drops. */
export const NarrowOnly = ({ children }: { children: ReactNode }) => (
  <span className="block text-foreground/60 lg:hidden dark:text-dark-foreground/60">
    {children}
  </span>
);
