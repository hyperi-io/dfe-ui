import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { useSourceDetailsContext } from '@/Sources/contexts/SourceDetailsContext';
import { useIsMutating } from '@tanstack/react-query';
import { Button } from 'antd';
import { useCallback, useState } from 'react';
import { MainSourcePromoteWizard } from './MainSourcePromoteWizard';
import { NonMainSourcePromoteWizard } from './NonMainSourcePromoteWizard';

const UNCOMMITTED_CLOSE_MESSAGE =
  'Field promotions have not been committed. Leave anyway and discard your review?';
export const DiscoverJsonPathsDrawer = ({
  disabled,
}: {
  disabled?: boolean;
}) => {
  const { isMainSource } = useSourceDetailsContext();
  const [isDrawerVisible, setIsDrawerVisible] = useState(false);

  const [isUncommittedChanges, setIsUncommittedChanges] = useState(false);

  const hasUncommittedChanges = isDrawerVisible && isUncommittedChanges;

  const closeDrawer = useCallback(() => {
    setIsDrawerVisible(false);
    setIsUncommittedChanges(false);
  }, []);

  const [openedAt, setOpenedAt] = useState(0);
  // Only writes started from the open drawer hold it.
  const isWriting =
    useIsMutating({
      predicate: (mutation) => mutation.state.submittedAt >= openedAt,
    }) > 0;
  // The wizard's own success closes while its write still counts as running.
  const handleClose = () => {
    if (!isWriting) closeDrawer();
  };

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.schema_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="primary"
            disabled={disabled}
            onClick={() => {
              setOpenedAt(Date.now());
              setIsDrawerVisible(true);
            }}
          >
            Promote Fields
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true, placement: 'bottom' }}>
          <Button type="primary" disabled>
            Promote Fields
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title="Promote Fields"
        open={isDrawerVisible}
        size="80%"
        onClose={handleClose}
        closable={!isWriting}
        destroyOnHidden
        preventClickaway={{
          enabled: hasUncommittedChanges && !isWriting,
          message: UNCOMMITTED_CLOSE_MESSAGE,
          title: 'Uncommitted changes',
        }}
      >
        {isMainSource ? (
          <MainSourcePromoteWizard
            isWriting={isWriting}
            onChange={setIsUncommittedChanges}
            onSuccess={closeDrawer}
          />
        ) : (
          <NonMainSourcePromoteWizard
            isWriting={isWriting}
            onChange={setIsUncommittedChanges}
            onSuccess={closeDrawer}
          />
        )}
      </Drawer>
    </>
  );
};
