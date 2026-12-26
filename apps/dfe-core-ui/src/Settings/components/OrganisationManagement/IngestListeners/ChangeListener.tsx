import { FormNotification } from '@/core/components/FormNotification';
import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ReauthPanel } from '@/core/components/ReauthPanel';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import { useChangeIngestListener } from '@/Settings/hooks/ingestListeners';
import {
  TChangedListener,
  TIngestListenerName,
  TListenerChange,
} from '@/Settings/hooks/ingestListeners/types';
import { App, Button } from 'antd';
import { useRef, useState } from 'react';
import { isNotApplied } from '@/Settings/components/OrganisationManagement/NotApplied';

const REAUTH_TARGET = 'ingest_listeners';

const CHANGES: Record<
  TListenerChange,
  { verb: string; done: string; consequence: string[] }
> = {
  open: {
    verb: 'Open',
    done: 'opened',
    consequence: [
      'Anyone your network rules let reach this listener can send data without a token. It goes to the default organisation.',
      'You can close it again here.',
    ],
  },
  close: {
    verb: 'Close',
    done: 'closed',
    consequence: [
      'Every sender without a token is rejected, from every organisation, until an ingest credential gives it one.',
      'You can open it again while no credential lists it.',
    ],
  },
};

/** Closes or opens a listener: the password, then the engine's dry run, then the confirmation that writes. */
export const ChangeListener = ({
  change,
  listener,
  label,
  offered,
  onChanged,
  onDone,
}: {
  change: TListenerChange;
  listener: TIngestListenerName;
  label: string;
  /** Offers the button. A dialog already open stays, so a refusal outlives the row changing under it. */
  offered: boolean;
  onChanged: (changed: TChangedListener) => void;
  /** The dialog has gone after a write, and with it the button that would take focus back. */
  onDone: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const { notification } = App.useApp();
  const written = useRef(false);
  const reauth = useReauthGrant(REAUTH_TARGET, 'setting');
  const check = useChangeIngestListener({
    listener,
    change,
    dryRun: true,
    reauth: reauth.grant,
  });
  const apply = useChangeIngestListener({
    listener,
    change,
    dryRun: false,
    reauth: reauth.grant,
    onSuccess: (result) => {
      written.current = true;
      onChanged(result);
      close();
      // Anything short of applied stays on the row, not in a toast.
      if (!isNotApplied(result)) {
        notification.success({
          title: `${label} listener ${CHANGES[change].done}`,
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
  const { verb, consequence } = CHANGES[change];

  const warning = consequence.map((line) => <p key={line}>{line}</p>);

  const trigger = (disabled: boolean) => (
    <Button
      aria-label={`${verb} the ${label} listener`}
      disabled={disabled}
      onClick={() => setOpen(true)}
    >
      {verb}
    </Button>
  );

  return (
    <RbacProtected
      action={RbacProtected.rbacActions.org_ingest_credentials_write}
    >
      <RbacProtected.Unrestricted>
        {offered && trigger(false)}
        <Modal
          title={`${verb} the ${label} listener?`}
          open={open}
          destroyOnHidden
          onCancel={close}
          afterClose={() => {
            if (!written.current) return;
            written.current = false;
            onDone();
          }}
          footer={null}
        >
          {confirming ? (
            <div className="flex flex-col gap-3">
              {warning}
              {apply.error && (
                <FormNotification type="error" text={apply.error.message} />
              )}
              <div className="flex justify-end gap-2">
                {/* The password button has gone, and a second Enter must not write. */}
                <Button autoFocus onClick={close}>
                  Cancel
                </Button>
                <Button
                  danger
                  type="primary"
                  loading={apply.isPending}
                  onClick={() => apply.mutate()}
                >
                  {verb} listener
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
              {warning}
            </ReauthPanel>
          )}
        </Modal>
      </RbacProtected.Unrestricted>
      {offered && (
        <RbacProtected.Restricted tooltip={{ show: true }}>
          {trigger(true)}
        </RbacProtected.Restricted>
      )}
    </RbacProtected>
  );
};
