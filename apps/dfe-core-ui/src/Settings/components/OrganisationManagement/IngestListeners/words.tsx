import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { Button } from 'antd';
import { useFetchYourOrganisation } from '@/core/hooks/useFetchYourOrganisation';
import {
  TIngestListener,
  TListenerChange,
  TListenerCredential,
} from '@/Settings/hooks/ingestListeners/types';
import { useOrganisationLabels } from '@/Settings/hooks/organisations/useOrganisationLabels';

const credentialPath = (org: string, credential: string) =>
  `/api/v1/orgs/${org}/ingest-credentials/${credential}`;

// A changed env file asks for a recreate, and the command follows the colon.
const bare = (command: string) => command.replace(/^recreate required: /, '');

/** How to restart the receiver on Docker, and what that stops. */
export const RestartCommand = ({ commands }: { commands: string[] }) => (
  <>
    <p className="m-0">
      Restart the receiver on the Docker host, from the folder the stack was
      deployed from. Every listener on it stops for a few seconds, so senders
      need to retry.
    </p>
    {commands.map((command) => (
      <CopyCodeBlock
        key={command}
        className="m-0 text-xs"
        code={bare(command)}
      />
    ))}
  </>
);

/**
 * When a change reaches the receiver, and who restarts it. A gRPC port started with no auth
 * takes it at a restart, every other listener on a reload (dfe-receiver docs/internals.md).
 */
const Timing = ({
  change,
  listener,
  label,
}: {
  change: TListenerChange;
  listener: TIngestListener;
  label: string;
}) => {
  if (!listener.restart_command) {
    return (
      <p>
        There is no command to run here. Your deployment passes the change to
        the receiver.
      </p>
    );
  }
  let when = `${label} ${change === 'open' ? 'opens' : 'closes'} as soon as the receiver reloads its settings, or at its next restart at the latest.`;
  if (change === 'close' && listener.name === 'grpc') {
    when = 'gRPC stays open until you restart the receiver.';
  }
  if (change === 'close' && listener.name === 'otlp') {
    when =
      'OTLP over HTTP closes as soon as the receiver reloads its settings. OTLP over gRPC stays open until you restart the receiver.';
  }
  return (
    <>
      <p>{when}</p>
      <RestartCommand commands={[listener.restart_command]} />
    </>
  );
};

export const OpenConsequence = ({
  listener,
  label,
}: {
  listener: TIngestListener;
  label: string;
}) => {
  const { data: yours, error, refetch } = useFetchYourOrganisation();
  return (
    <>
      <p>
        Anyone your network rules let reach this listener can send data without
        a token.
      </p>
      {!yours && error && (
        <p>
          {`Your organisation couldn't be read, so where data sent without a token is stored isn't known. ${error.message} `}
          <Button size="small" onClick={() => void refetch()}>
            Try again
          </Button>
        </p>
      )}
      {yours && (
        <p>
          {yours.name
            ? `Data sent without a token is stored under ${yours.display_name || yours.name}, your organisation.`
            : 'No organisation is named as yours, so data sent without a token is stored as unassigned.'}
        </p>
      )}
      <Timing change="open" listener={listener} label={label} />
      <p>You can close it again here.</p>
    </>
  );
};

/** A credential write by hand needs more than the sign-in. */
const CredentialSignIn = () => (
  <p>
    Send it with an API key. A password sign-in also needs an X-DFE-Reauth
    header, with a grant from POST /api/v1/auth/reauth of kind credential.
  </p>
);

export const CloseConsequence = ({
  listener,
  label,
}: {
  listener: TIngestListener;
  label: string;
}) => {
  if (listener.credential_count > 0) {
    return (
      <>
        <p>{`Every sender on ${label} without a token is rejected, from every organisation.`}</p>
        <Timing change="close" listener={listener} label={label} />
      </>
    );
  }
  return (
    <>
      <p>{`Every sender on ${label} is rejected, from every organisation, because no token exists for this listener yet.`}</p>
      {listener.name === 'http' && (
        <p>DFE&apos;s own synthetic data still gets in.</p>
      )}
      <Timing change="close" listener={listener} label={label} />
      <p>
        {
          'To let senders back in, create an ingest credential and give its token to each sender. The console has no screen for that yet: send a PUT with the header '
        }
        <span className="whitespace-nowrap">If-None-Match: *</span>
        {' and the body '}
        <span className="whitespace-nowrap">{`{"listeners":["${listener.name}"]}`}</span>
        {' to'}
      </p>
      <CopyCodeBlock code={credentialPath('{org}', '{credential}')} />
      <CredentialSignIn />
      <p>
        You can reopen it here, with your password, as long as no credential has
        been added for it.
      </p>
    </>
  );
};

/** Why a listener cannot be opened yet, and the smallest change that would let it. */
export const Blocked = ({
  label,
  holders,
  hidden,
}: {
  label: string;
  holders: TListenerCredential[];
  /** Credentials covering it that belong to organisations the caller can't see. */
  hidden: number;
}) => {
  const { orgLabel } = useOrganisationLabels();
  const one = holders.length === 1;
  const sole = holders.filter((held) => held.listeners.length === 1).length;
  let advice = `Removing ${label} from ${one ? 'that credential' : 'each of them'} is the smaller step. Deleting a credential stops its other listeners too.`;
  if (sole === holders.length) {
    advice = one
      ? 'It covers nothing else, so delete it, then open the listener here.'
      : 'They cover nothing else, so delete them, then open the listener here.';
  } else if (sole) {
    advice = `${advice} A credential that covers nothing else has to be deleted.`;
  }
  return (
    <>
      <p>{`${label} requires a token. Senders with a valid one can still send.`}</p>
      {holders.map((held) => (
        <p key={held.name}>
          {`Ingest credential '${held.name}' of ${orgLabel(held.org)} covers it.`}
        </p>
      ))}
      {hidden > 0 && (
        <p>{`Ingest credentials of organisations you can't see cover it too (${hidden}). Their administrators have to change those.`}</p>
      )}
      {holders.length > 0 && (
        <>
          <p>{advice}</p>
          <p>
            The console has no screen for credentials yet. GET the credential
            first. Then send a PUT with its ETag in If-Match, keeping its orgs
            and default_org and changing only listeners, or send a DELETE, to
          </p>
          {holders.map((held) => (
            <CopyCodeBlock
              key={held.name}
              code={credentialPath(held.org, held.name)}
            />
          ))}
          <CredentialSignIn />
        </>
      )}
    </>
  );
};
