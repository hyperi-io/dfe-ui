import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ReauthPanel } from '@/core/components/ReauthPanel';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  useChangeIngestListener,
  useRefreshIngestListeners,
} from '@/Settings/hooks/ingestListeners';
import {
  TChangedListener,
  TIngestListener,
  TListenerChange,
} from '@/Settings/hooks/ingestListeners/types';
import { App, Button, Spin } from 'antd';
import { useRef, useState } from 'react';
import { isNotApplied } from '@/Settings/components/OrganisationManagement/NotApplied';
import { Blocked, CloseConsequence, OpenConsequence } from './words';

const REAUTH_TARGET = 'ingest_listeners';

export const CHANGES = {
  open: {
    verb: 'Open',
    done: 'opened',
    doing: 'opening',
    before: 'closed',
    keep: 'open',
  },
  close: {
    verb: 'Close',
    done: 'closed',
    doing: 'closing',
    before: 'open',
    keep: 'closed',
  },
} as const;

/** Closes or opens a listener from one dialog, which says what follows and takes the password. */
export const ChangeListener = ({
  change,
  listener,
  label,
  offered,
  keep = false,
  retry = false,
  stale = false,
  onChanged,
  onDone,
}: {
  change: TListenerChange;
  listener: TIngestListener;
  label: string;
  /** Offers the button. A dialog already open stays, so a refusal outlives the row changing under it. */
  offered: boolean;
  /** Calls off a change the receiver has not taken, so the button says what stays. */
  keep?: boolean;
  /** Writes the state the list already holds, for a write that did not reach the receiver. */
  retry?: boolean;
  /** The list could not be read again, so nothing may be changed from it. */
  stale?: boolean;
  onChanged: (changed: TChangedListener) => void;
  /** The dialog has gone after a write, and with it the button that would take focus back. */
  onDone: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const { notification } = App.useApp();
  const written = useRef(false);
  const refresh = useRefreshIngestListeners();
  const reauth = useReauthGrant(REAUTH_TARGET, 'setting');
  // The direction the dialog opened with, which a list read behind it must not flip.
  const [asked, setAsked] = useState(change);
  const shown = open ? asked : change;
  const apply = useChangeIngestListener({
    listener: listener.name,
    change: shown,
    reauth: reauth.grant,
    onSuccess: (result) => {
      written.current = true;
      onChanged(result);
      close();
      // Anything short of applied stays on the row, not in a toast.
      if (!isNotApplied(result) && result.receiver_in_step !== false) {
        const covered = shown === 'close' && listener.credential_count > 0;
        notification.success({
          title: `${label} listener ${covered ? 'requires a token' : CHANGES[shown].done}`,
          placement: 'bottomLeft',
        });
      }
    },
  });

  const close = () => {
    reauth.drop();
    apply.reset();
    setOpen(false);
  };

  const show = async () => {
    setAsked(change);
    setOpen(true);
    if (change !== 'open') return;
    // A credential added since the list was read is met before the password.
    setChecking(true);
    await refresh();
    setChecking(false);
  };

  const { verb, done, doing, before, keep: kept } = CHANGES[shown];
  const name = keep
    ? `Keep the ${label} listener ${kept}`
    : `${verb} the ${label} listener`;
  const confirm = keep ? `Keep ${kept}` : `${verb} listener`;
  const blocked =
    !checking && shown === 'open' && listener.credential_count > 0;
  // Another writer got there first, so the state on screen proves nothing.
  const overtaken =
    getApiErrorResponseBody(apply.error)?.code === 'conflict' ||
    (shown !== change && !apply.error && !apply.isPending);
  // Why the list on screen is no ground for a write.
  let unsure = shown === 'open' ? listener.closed_reason : undefined;
  if (stale) {
    unsure = "The list couldn't be read again, so it may be out of date.";
  }

  /** The listener's state first, then why, then what to press. */
  const failure = ({ message }: Error) => {
    const reached =
      shown === 'close' ? listener.token_required : !listener.token_required;
    let state = `Not confirmed ${done}. The list still shows ${label} ${before}.`;
    if (retry) {
      state = `Still not ${done}.`;
    } else if (reached) {
      state = `The list shows ${label} ${done}, and the change may not be saved.`;
    }
    const why = /[.!?]$/.test(message) ? message : `${message}.`;
    return new Error(`${state} ${why} Press ${confirm} to try again.`);
  };

  const body = () => {
    if (checking) {
      return <Spin className="block" />;
    }
    if (unsure && !apply.isPending) {
      return (
        <div className="flex flex-col gap-3">
          <p>{unsure}</p>
          {apply.error && <p>{failure(apply.error).message}</p>}
          <div className="flex justify-end">
            <Button autoFocus type="primary" onClick={close}>
              OK
            </Button>
          </div>
        </div>
      );
    }
    if (blocked || overtaken) {
      return (
        <div className="flex flex-col gap-3">
          {blocked ? (
            <Blocked
              label={label}
              holders={listener.credentials ?? []}
              hidden={
                listener.credential_count - (listener.credentials ?? []).length
              }
            />
          ) : (
            <p>Someone else changed this. Reload to see the current state.</p>
          )}
          <div className="flex justify-end">
            <Button
              autoFocus
              type="primary"
              onClick={() => {
                close();
                if (!blocked) void refresh();
              }}
            >
              {blocked ? 'OK' : 'Reload'}
            </Button>
          </div>
        </div>
      );
    }
    return (
      <ReauthPanel
        confirmLabel={confirm}
        danger
        error={apply.error && failure(apply.error)}
        isPending={apply.isPending}
        kind="setting"
        passwordErrorNote="Nothing was changed. Enter your password again."
        target={REAUTH_TARGET}
        onCancel={close}
        onGranted={(grant) => {
          reauth.keep(grant);
          apply.reset();
          apply.mutate();
        }}
      >
        {shown === 'open' ? (
          <OpenConsequence listener={listener} label={label} />
        ) : (
          <CloseConsequence listener={listener} label={label} />
        )}
      </ReauthPanel>
    );
  };

  const trigger = (disabled: boolean) => (
    <Button
      aria-label={retry ? `Retry ${doing} the ${label} listener` : name}
      disabled={disabled}
      onClick={() => void show()}
    >
      {retry ? 'Retry' : keep ? `Keep ${kept}` : verb}
    </Button>
  );

  return (
    <RbacProtected
      action={RbacProtected.rbacActions.org_ingest_credentials_write}
    >
      <RbacProtected.Unrestricted>
        {offered && trigger(stale)}
        <Modal
          title={blocked ? `${label} can't be opened yet` : `${name}?`}
          open={open}
          destroyOnHidden
          onCancel={close}
          // A refusal that arrives after the dialog has gone would be lost.
          closable={!apply.isPending}
          mask={{ closable: !apply.isPending }}
          keyboard={!apply.isPending}
          afterClose={() => {
            if (!written.current) return;
            written.current = false;
            onDone();
          }}
          footer={null}
        >
          {body()}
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
