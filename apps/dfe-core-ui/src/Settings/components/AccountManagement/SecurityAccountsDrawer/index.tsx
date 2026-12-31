import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { IconLock } from '@repo/dfe-icons';
import { useIsMutating } from '@tanstack/react-query';
import { Button } from 'antd';
import { useState } from 'react';
import { SecurityAccountsDetails } from './SecurityAccountsDetails';

export const SecurityAccountsDrawer = () => {
  const [open, setOpen] = useState(false);
  // Closing while a set is being issued would lose the only copy of its tokens.
  const issuing =
    useIsMutating({ mutationKey: QUERY_KEYS.recovery.tokens() }) > 0;

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.account_write}>
        <RbacProtected.Unrestricted>
          <Button
            type="primary"
            icon={<IconLock />}
            onClick={() => setOpen(true)}
          >
            Manage Security Accounts
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted
          tooltip={{ show: true, placement: 'bottomRight' }}
        >
          <Button
            type="primary"
            icon={<IconLock />}
            disabled
            onClick={() => setOpen(true)}
          >
            Manage Security Accounts
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title="Manage Security Accounts"
        open={open}
        closable={!issuing}
        // Forty percent of a narrow window leaves no room for the account cards.
        size="max(40%, min(100%, 30rem))"
        onClose={() => setOpen(false)}
      >
        <SecurityAccountsDetails />
      </Drawer>
    </>
  );
};
