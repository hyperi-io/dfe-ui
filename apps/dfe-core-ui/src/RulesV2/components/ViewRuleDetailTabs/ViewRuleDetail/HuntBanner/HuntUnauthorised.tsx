import { NotificationCard } from '@/core/components/NotificationCard';
import { IconExternalLink } from '@repo/dfe-icons';
import { Button } from 'antd';

export const HuntUnauthorised = ({
  ruleName,
  associatedHuntCount,
}: {
  ruleName: string;
  associatedHuntCount: number;
}) => {
  return associatedHuntCount > 0 ? (
    <NotificationCard
      className="w-full"
      title={`${associatedHuntCount} ${associatedHuntCount === 1 ? 'hunt is' : 'hunts are'} associated with this rule`}
      type="info"
      variant="subtle"
      action={
        <>
          <Button
            icon={<IconExternalLink />}
            type="default"
            target="_blank"
            rel="noopener noreferrer"
            href={`/hunts?rule=${encodeURIComponent(ruleName)}`}
          >
            View associated hunts
          </Button>
        </>
      }
    />
  ) : (
    <NotificationCard
      className="w-full"
      title="No hunts associated with this rule"
      description="This rule is not associated with any hunts."
      type="warning"
      variant="subtle"
    />
  );
};
