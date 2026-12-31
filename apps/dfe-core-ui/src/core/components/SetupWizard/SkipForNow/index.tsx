import { Tooltip } from '@/core/components/Tooltip';
import { Button } from 'antd';

export const SkipForNow = ({
  goNext,
  disabled,
  title = 'You can always configure this later in the app.',
}: {
  goNext: () => void;
  disabled?: boolean;
  title?: React.ReactNode;
}) => {
  return (
    <Tooltip destroyOnHidden title={title}>
      <Button type="default" disabled={disabled} onClick={goNext}>
        Skip for now
      </Button>
    </Tooltip>
  );
};
