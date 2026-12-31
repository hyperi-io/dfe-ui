import { Drawer } from '@/core/components/Drawer';
import {
  CreateApiKeyForm,
  CreateApiKeyFormSchema,
} from '@/Settings/components/ApiKeyManagement/CreateApiKeyForm';
import { TApiKeyCreateResponse } from '@/Settings/hooks/apiKeys/useCreateApiKey/types';
import { usePreventNavigate } from '@/core/hooks/usePreventNavigate';
import { CREATE_API_KEY_MUTATION } from '@/Settings/hooks/apiKeys/useCreateApiKey';
import { useIsMutating } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

/** Open while it holds the values of the key being cloned. */
export const CloneApiKeyDrawer = ({
  initialValues,
  onClose,
}: {
  initialValues?: CreateApiKeyFormSchema;
  onClose: () => void;
}) => {
  const open = initialValues !== undefined;
  const [data, setData] = useState<TApiKeyCreateResponse | null>(null);

  const mustAcknowledgeCopy = open && data != null;
  const generating =
    useIsMutating({ mutationKey: CREATE_API_KEY_MUTATION }) > 0;

  const handleAccept = useCallback(() => {
    onClose();
    setData(null);
  }, [onClose]);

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
    <Drawer
      title={data ? 'API Key Generated' : 'Clone API Key'}
      open={open}
      onClose={handleClose}
      keyboard={!mustAcknowledgeCopy}
      // The key comes back once, to the form that asked for it.
      closable={!generating}
      // Once a key is shown, closing asks about the copy instead.
      preventClickaway={data ? { enabled: false } : undefined}
    >
      <CreateApiKeyForm
        initialValues={initialValues}
        onSuccess={handleSuccess}
        onAccept={handleAccept}
      />
    </Drawer>
  );
};
