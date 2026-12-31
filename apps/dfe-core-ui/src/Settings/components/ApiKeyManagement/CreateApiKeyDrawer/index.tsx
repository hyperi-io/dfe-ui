import { Drawer } from '@/core/components/Drawer';
import { RbacProtected } from '@/core/components/RbacProtected';
import { CreateApiKeyForm } from '@/Settings/components/ApiKeyManagement/CreateApiKeyForm';
import { TApiKeyCreateResponse } from '@/Settings/hooks/apiKeys/useCreateApiKey/types';
import { usePreventNavigate } from '@/core/hooks/usePreventNavigate';
import { CREATE_API_KEY_MUTATION } from '@/Settings/hooks/apiKeys/useCreateApiKey';
import { useIsMutating } from '@tanstack/react-query';
import { Button } from 'antd';
import { useCallback, useState } from 'react';

export const CreateApiKeyDrawer = () => {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<TApiKeyCreateResponse | null>(null);

  const mustAcknowledgeCopy = open && data != null;
  const generating =
    useIsMutating({ mutationKey: CREATE_API_KEY_MUTATION }) > 0;

  const handleAccept = useCallback(() => {
    setOpen(false);
    setData(null);
  }, []);

  const { confirmLeave } = usePreventNavigate({
    enabled: mustAcknowledgeCopy || (open && generating),
    blockBrowserBack: true,
    modal: data
      ? {
          title: 'Have you copied the API key?',
          message: 'You will not be able to retrieve it later.',
          okText: 'I have copied the API key',
          cancelText: 'Cancel',
          okButtonProps: { danger: false },
        }
      : {
          title: 'The API key is still being generated',
          message: 'It is shown once, here. Leave now and it is lost.',
          okText: 'Leave',
          cancelText: 'Stay',
        },
  });

  const handleSuccess = useCallback((data: TApiKeyCreateResponse) => {
    setData(data);
  }, []);

  const handleClose = useCallback(() => {
    confirmLeave(handleAccept);
  }, [confirmLeave, handleAccept]);

  return (
    <>
      <RbacProtected action={RbacProtected.rbacActions.api_key_write}>
        <RbacProtected.Unrestricted>
          <Button type="primary" onClick={() => setOpen(true)}>
            Generate API Key
          </Button>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted tooltip={{ show: true }}>
          <Button type="primary" disabled>
            Generate API Key
          </Button>
        </RbacProtected.Restricted>
      </RbacProtected>

      <Drawer
        title={data ? 'API Key Generated' : 'Generate API Key'}
        open={open}
        onClose={handleClose}
        keyboard={!mustAcknowledgeCopy}
        // The key comes back once, to the form that asked for it.
        closable={!generating}
        // Once a key is shown, closing asks about the copy instead.
        preventClickaway={data ? { enabled: false } : undefined}
      >
        <CreateApiKeyForm onSuccess={handleSuccess} onAccept={handleAccept} />
      </Drawer>
    </>
  );
};
