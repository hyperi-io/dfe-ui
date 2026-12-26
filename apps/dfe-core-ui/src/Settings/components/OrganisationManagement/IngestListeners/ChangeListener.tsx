import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { ReauthPanel } from '@/core/components/ReauthPanel';
import { useFetchYourOrganisation } from '@/core/hooks/useFetchYourOrganisation';
import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import {
  useChangeIngestListener,
  useRefreshIngestListeners,
} from '@/Settings/hooks/ingestListeners';
import {
  TChangedListener,
  TIngestListener,
  TListenerChange,
  TListenerCredential,
} from '@/Settings/hooks/ingestListeners/types';
import { useOrganisationLabels } from '@/Settings/hooks/organisations/useOrganisationLabels';
import { App, Button, Spin } from 'antd';
import { useRef, useState } from 'react';
import { isNotApplied } from '@/Settings/components/OrganisationManagement/NotApplied';

const REAUTH_TARGET = 'ingest_listeners';

export const CHANGES = {
  open: { verb: 'Open', done: 'opened', doing: 'opening', before: 'closed' },
  close: { verb: 'Close', done: 'closed', doing: 'closing', before: 'open' },
} as const;

const OpenConsequence = () => {
  const { data: yours } = useFetchYourOrganisation();
  return (
    <>
      <p>
        Anyone your network rules let reach this listener can send data without
        a token.
      </p>
      {yours && (
        <p>
          {yours.name
            ? `It is stored under ${yours.display_name || yours.name}, your organisation.`
            : 'No organisation is named as yours, so it is stored as unassigned.'}
        </p>
      )}
      <p>You can close it again here.</p>
    </>
  );
};

const CloseConsequence = ({
  label,
  covered,
}: {
  label: string;
  covered: boolean;
}) => {
  if (covered) {
    return (
      <p>{`Once the receiver restarts, every sender on ${label} without a token is rejected, from every organisation.`}</p>
    );
  }
  return (
    <>
      <p>{`Once the receiver restarts, every sender on ${label} is rejected, from every organisation, because no token exists for this listener yet.`}</p>
      <p>{`To let senders back in, add an ingest credential for ${label} and give its token to each sender. Credentials are added through the API, as the console has no screen for them.`}</p>
      <p>You can open it again until a credential is added for it.</p>
    </>
  );
};

/** Why a listener stays closed, and the smallest change that would let it open. */
const Blocked = ({
  label,
  holders,
}: {
  label: string;
  holders: TListenerCredential[];
}) => {
  const { orgLabel } = useOrganisationLabels();
  const one = holders.length === 1;
  const sole = holders.filter((held) => held.listeners.length === 1).length;
  let advice = `Removing ${label} from ${one ? 'that credential' : 'each of them'} is the smaller step. Deleting a credential stops its other listeners too.`;
  if (sole === holders.length) {
    advice = one
      ? 'It covers nothing else, so delete it to open the listener.'
      : 'They cover nothing else, so delete them to open the listener.';
  } else if (sole) {
    advice = `${advice} A credential that covers nothing else has to be deleted.`;
  }
  return (
    <>
      <p>{`${label} stays closed.`}</p>
      {holders.map((held) => (
        <p key={held.name}>
          {`Ingest credential '${held.name}' of ${orgLabel(held.org)} covers it.`}
        </p>
      ))}
      <p>{advice}</p>
      <p>
        Credentials are changed through the API, as the console has no screen
        for them.
      </p>
    </>
  );
};

/** Closes or opens a listener from one dialog, which says what follows and takes the password. */
export const ChangeListener = ({
  change,
  listener,
  label,
  offered,
  retry = false,
  onChanged,
  onDone,
}: {
  change: TListenerChange;
  listener: TIngestListener;
  label: string;
  /** Offers the button. A dialog already open stays, so a refusal outlives the row changing under it. */
  offered: boolean;
  /** Writes the state the list already holds, for a write that did not reach the receiver. */
  retry?: boolean;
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
  const apply = useChangeIngestListener({
    listener: listener.name,
    change,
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
    apply.reset();
    setOpen(false);
  };

  const show = async () => {
    setOpen(true);
    if (change !== 'open') return;
    // A credential added since the list was read is met before the password.
    setChecking(true);
    await refresh();
    setChecking(false);
  };

  const { verb, done, doing, before } = CHANGES[change];
  const covered = listener.credential_count > 0;

  /** The listener's state first, then why, then what to press. */
  const failure = ({ message }: Error) => {
    const reached =
      change === 'close' ? listener.token_required : !listener.token_required;
    let state = `Not ${done}. ${label} is still ${before}.`;
    if (retry) {
      state = `Still not ${done}.`;
    } else if (reached) {
      state = `The list shows ${label} ${done}, and the change may not be saved.`;
    }
    const why = /[.!?]$/.test(message) ? message : `${message}.`;
    return new Error(`${state} ${why} Press ${verb} listener to try again.`);
  };

  const body = () => {
    if (checking) {
      return <Spin className="block" />;
    }
    if (change === 'open' && covered) {
      return (
        <div className="flex flex-col gap-3">
          <Blocked label={label} holders={listener.credentials ?? []} />
          <div className="flex justify-end">
            <Button autoFocus onClick={close}>
              Close
            </Button>
          </div>
        </div>
      );
    }
    return (
      <ReauthPanel
        confirmLabel={`${verb} listener`}
        danger
        error={apply.error && failure(apply.error)}
        isPending={apply.isPending}
        kind="setting"
        target={REAUTH_TARGET}
        onCancel={close}
        onGranted={(grant) => {
          reauth.keep(grant);
          apply.reset();
          apply.mutate();
        }}
      >
        {change === 'open' ? (
          <OpenConsequence />
        ) : (
          <CloseConsequence label={label} covered={covered} />
        )}
      </ReauthPanel>
    );
  };

  const trigger = (disabled: boolean) => (
    <Button
      aria-label={
        retry
          ? `Retry ${doing} the ${label} listener`
          : `${verb} the ${label} listener`
      }
      disabled={disabled}
      onClick={() => void show()}
    >
      {retry ? 'Retry' : verb}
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
