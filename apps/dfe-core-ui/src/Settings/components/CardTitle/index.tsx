import type { ReactNode } from 'react';

/** A card's name and optional subtitle, each on one line with an ellipsis and the whole value on hover. */
export const CardTitle = ({
  name,
  subtitle,
  tag,
}: {
  name: string;
  subtitle?: string;
  tag?: ReactNode;
}) => (
  <div className="flex flex-col items-center w-full min-w-0">
    <h3 className="flex items-center justify-center gap-2 font-medium max-w-full min-w-0">
      <span className="min-w-0 truncate" title={name}>
        {name}
      </span>
      {tag && <span className="shrink-0">{tag}</span>}
    </h3>
    {subtitle && (
      <p
        className="max-w-full truncate text-xs text-foreground/50 dark:text-dark-foreground/50"
        title={subtitle}
      >
        {subtitle}
      </p>
    )}
  </div>
);
