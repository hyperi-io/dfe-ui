import { cn } from '@/core/utils/style';

interface ToolbarProps {
  children: React.ReactNode;
  className?: string;
}

export const Toolbar = ({ className, children }: ToolbarProps) => {
  return (
    <div
      className={cn(
        `min-h-(--toolbar-height)`,
        'pl-6 pr-4 py-2 flex flex-wrap items-center gap-2 bg-background dark:bg-dark-background border-b border-solid border-background-secondary dark:border-dark-background-secondary shadow-xs',
        // Where the tabs and buttons don't fit one row, the buttons take the next
        '[&>nav]:w-auto [&>nav]:grow [&>nav]:flex-wrap [&>nav_a]:whitespace-nowrap [&>div]:flex-wrap',
        className,
      )}
    >
      {children}
    </div>
  );
};
