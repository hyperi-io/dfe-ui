import { RbacProtected } from '@/core/components/RbacProtected';
import { HuntAuthorised } from './HuntAuthorised';
import { HuntUnauthorised } from './HuntUnauthorised';

export const HuntBanner = ({
  ruleName,
  associatedHuntCount,
}: {
  ruleName: string;
  associatedHuntCount: number;
}) => {
  return (
    <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
      <RbacProtected.Unrestricted>
        <HuntAuthorised ruleName={ruleName} />
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted className="w-full opacity-100">
        <HuntUnauthorised
          ruleName={ruleName}
          associatedHuntCount={associatedHuntCount}
        />
      </RbacProtected.Restricted>
    </RbacProtected>
  );
};
