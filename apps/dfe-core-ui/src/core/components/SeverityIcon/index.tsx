import { cn } from '@/core/utils/style';
import { IconUrgent } from '@repo/dfe-icons';
import { Tooltip } from '@repo/dfe-shared-ui';

const SEVERITY_COLOR: Record<string, string> = {
  low: 'bg-green-500',
  medium: 'bg-yellow-500',
  high: 'bg-orange-500',
  critical: 'bg-red-500',
};

/** A rule's severity as a coloured mark, grey for one it has no colour for. */
export const SeverityIcon = ({ severity }: { severity: string }) => (
  <Tooltip title={`Severity: ${severity}`}>
    <span
      role="img"
      aria-label={`Severity: ${severity}`}
      className={cn(
        'rounded-full p-0.5 text-white',
        SEVERITY_COLOR[severity] || 'text-gray-500',
      )}
    >
      <IconUrgent className="w-4 h-4" />
    </span>
  </Tooltip>
);
