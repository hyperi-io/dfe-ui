'use client';

import { MainContentCard } from '@/core/components/ContentCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { Splitter } from '@/core/components/Splitter';
import { ListHuntsTree } from '@/Hunts/components/ListHuntsTree';
import { ViewHuntDetail } from '@/Hunts/components/ViewHuntDetail';
import {
  ListHuntsProvider,
  useListHuntsContext,
} from '@/Hunts/contexts/ListHuntsContext';
import { useSelectFirstItem } from '@/core/hooks/useSelectFirstItem';

const HuntListSceneBase = () => {
  const { setSelectedHuntName, data } = useListHuntsContext();

  useSelectFirstItem({
    param: 'name',
    first: data.items[0]?.name,
    select: setSelectedHuntName,
  });
  return (
    <Splitter
      leftPanelContent={<ListHuntsTree />}
      rightPanelContent={<ViewHuntDetail />}
    />
  );
};

export const HuntListScene = () => {
  return (
    <MainContentCard>
      <RbacProtected action={RbacProtected.rbacActions.hunt_read}>
        <RbacProtected.Unrestricted>
          <ListHuntsProvider>
            <HuntListSceneBase />
          </ListHuntsProvider>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted>
          <RbacProtected.RestrictedRoute />
        </RbacProtected.Restricted>
      </RbacProtected>
    </MainContentCard>
  );
};
