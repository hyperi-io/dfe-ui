import { FormNotification } from '@/core/components/FormNotification';
import { isStale, writeProblem } from '@/RuleFeeds/utils/writeProblem';
import { Button } from 'antd';

export const WriteProblem = ({
  error,
  onReload,
}: {
  error: Error | null;
  onReload?: () => void;
}) => {
  if (!error) return null;

  return (
    <div role="alert" className="flex flex-col items-start gap-2">
      <FormNotification text={writeProblem(error)} type="error" />
      {isStale(error) && onReload && (
        <Button size="small" onClick={onReload}>
          Load the new one
        </Button>
      )}
    </div>
  );
};
