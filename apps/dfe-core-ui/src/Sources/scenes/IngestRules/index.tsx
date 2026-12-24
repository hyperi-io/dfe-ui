'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { RbacProtected } from '@/core/components/RbacProtected';
import { IngestProcedures } from '@/Sources/components/IngestProcedures';

/** The order the receiver's rules run in, and the compatibility profiles they include. */
export const IngestRulesScene = () => {
  return (
    <MainContentCard className="relative p-0!">
      {/* Out of flow, so the column stays the window's height and this box scrolls */}
      <CustomScrollbar
        innerPadding={false}
        className="absolute inset-0 px-6 py-4"
      >
        <RbacProtected action={RbacProtected.rbacActions.source_read}>
          <RbacProtected.Unrestricted>
            <IngestProcedures />
          </RbacProtected.Unrestricted>
          <RbacProtected.Restricted>
            <RbacProtected.RestrictedRoute />
          </RbacProtected.Restricted>
        </RbacProtected>
      </CustomScrollbar>
    </MainContentCard>
  );
};
