'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Outcomes } from '@/Packs/components/Outcomes';
import { PackDrawer } from '@/Packs/components/PackDrawer';
import { PackList } from '@/Packs/components/PackList';
import { usePacksUrl } from '@/Packs/hooks/url';

const { packs_read } = RbacProtected.rbacActions;

const Base = () => {
  const { open, openPack, closePack } = usePacksUrl();

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0">
        A pack is a set of sources, rules, hunts and dashboards that ships with
        the engine. Install one for the organisations that should have it.
      </p>
      {/* The drawer shows its own pack's outcomes while it's open. */}
      {!open && <Outcomes />}
      <PackList onOpen={openPack} />
      <PackDrawer name={open} onClose={closePack} />
    </div>
  );
};

export const PacksScene = () => (
  <MainContentCard>
    <RbacProtected action={[packs_read]}>
      <RbacProtected.Unrestricted>
        <Base />
      </RbacProtected.Unrestricted>
      <RbacProtected.Restricted>
        <RbacProtected.RestrictedRoute />
      </RbacProtected.Restricted>
    </RbacProtected>
  </MainContentCard>
);
