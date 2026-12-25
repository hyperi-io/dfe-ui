import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ReauthPanel } from '@/core/components/ReauthPanel';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import { useOpenIngestListener } from '@/Settings/hooks/ingestListeners';
import { TIngestListenerName } from '@/Settings/hooks/ingestListeners/types';
import { App, Button } from 'antd';
import { useState } from 'react';

const REAUTH_TARGET = 'ingest_listeners';

/** Opens a closed listener: the password, then the engine's dry run, then the confirmation that writes. */
export const OpenListener = ({
  listener,
  label,
  canOpen,
}: {
  listener: TIngestListenerName;
  label: string;
  /** Offers the button. A dialog already open stays, so a refusal outlives the row changing under it. */
  canOpen: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const reauth = useReauthGrant(REAUTH_TARGET, 'setting');
  const check = useOpenIngestListener({
    listener,
    dryRun: true,
    reauth: reauth.grant,
  });
  const apply = useOpenIngestListener({
    listener,
    dryRun: false,
    reauth: reauth.grant,
    onSuccess: (appsSyncError) => {
      close();
      if (appsSyncError) {
        notification.warning({
          title: `${label} listener opened, but the apps were not updated`,
          description: appsSyncError,
          placement: 'bottomLeft',
        });
      } else {
        notification.success({
          title: `${label} listener opened`,
          placement: 'bottomLeft',
        });
      }
    },
  });

  const close = () => {
    reauth.drop();
    check.reset();
    apply.reset();
    setOpen(false);
  };

  // An expired grant goes back to the password step.
  const expired =
    getApiErrorResponseBody(apply.error)?.code === 'reauth_required';
  const confirming = check.isSuccess && !expired;

  const consequence = (
    <p>
      Once open, the {label} listener accepts senders that send no token, and
      their records go to the default organisation.
    </p>
  );

  const trigger = (disabled: boolean) => (
    <Button
      aria-label={`Open the ${label} listener`}
      disabled={disabled}
      onClick={() => setOpen(true)}
    >
      Open
    </Button>
  );

  return (
    <RbacProtected
      action={RbacProtected.rbacActions.org_ingest_credentials_write}
    >
      <RbacProtected.Unrestricted>
        {canOpen && trigger(false)}
        <Modal
          title={`Open the ${label} listener?`}
          open={open}
          destroyOnHidden
          onCancel={close}
          footer={null}
        >
          {confirming ? (
            <div className="flex flex-col gap-3">
              {consequence}
              {apply.error && (
                <FormNotification type="error" text={apply.error.message} />
              )}
              <div className="flex justify-end gap-2">
                <Button onClick={close}>Cancel</Button>
                <Button
                  danger
                  type="primary"
                  loading={apply.isPending}
                  onClick={() => apply.mutate()}
                >
                  Open listener
                </Button>
              </div>
            </div>
          ) : (
            <ReauthPanel
              confirmLabel="Continue"
              error={expired ? apply.error : check.error}
              isPending={check.isPending}
              kind="setting"
              target={REAUTH_TARGET}
              onCancel={close}
              onGranted={(grant) => {
                reauth.keep(grant);
                apply.reset();
                check.mutate();
              }}
            >
              {consequence}
            </ReauthPanel>
          )}
        </Modal>
      </RbacProtected.Unrestricted>
      {canOpen && (
        <RbacProtected.Restricted tooltip={{ show: true }}>
          {trigger(true)}
        </RbacProtected.Restricted>
      )}
    </RbacProtected>
  );
};
