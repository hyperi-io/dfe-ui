import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { Modal } from '@/core/components/Modal';
import type { TIssuedRecoveryTokens } from '@/core/hooks/useRecovery';
import { App, Button } from 'antd';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { HeldNotice } from './HeldNotice';

const WHAT_FOR =
  'Each token creates or resets one local admin and nothing else, which spends it. Use one when no admin can sign in.';

/** What a saved file says about a set that doesn't work yet. */
const heldLines = ({ git }: TIssuedRecoveryTokens, replaces: boolean) => [
  'NOT USABLE YET: this set is waiting for review.',
  ...(git.pending?.pr_url ? [`Review request: ${git.pending.pr_url}`] : []),
  ...(!git.pending?.pr_url && git.pending?.command
    ? [`A reviewer accepts it with: ${git.pending.command}`]
    : []),
  ...(replaces ? ['Until then the old set keeps working.'] : []),
];

const download = (issued: TIssuedRecoveryTokens, replaces: boolean) => {
  const text = [
    `DFE recovery tokens for ${window.location.host}`,
    `Issued ${issued.issued_at}`,
    WHAT_FOR,
    `To use one, open ${window.location.origin}/login and choose "Use a recovery token".`,
    ...(issued.live ? [] : ['', ...heldLines(issued, replaces)]),
    '',
    ...issued.tokens,
    '',
  ].join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dfe-recovery-tokens.txt';
  link.click();
  URL.revokeObjectURL(url);
};

/**
 * The one time a set can be read. Until it is copied, going back or leaving the
 * page is held, from the request on. Mount it with each request.
 */
export const TokensModal = ({
  issued,
  pending,
  replaces,
  onClose,
}: {
  issued?: TIssuedRecoveryTokens;
  /** The set has been asked for and not yet answered. */
  pending: boolean;
  replaces: boolean;
  onClose: () => void;
}) => {
  const { modal } = App.useApp();
  // A browser doesn't say whether a download was saved, so only a copy counts.
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  // A spare history entry, so Back stays on this page while the question is asked.
  const spare = useRef(false);
  const asking = useRef(false);

  const dropSpare = () => {
    if (!spare.current) return;
    spare.current = false;
    window.history.back();
  };

  const ask = (leave: () => void) => {
    if (asking.current) return;
    asking.current = true;
    modal.confirm({
      title: downloaded
        ? 'Is the file saved?'
        : 'Close without saving the tokens?',
      content: "They can't be shown again.",
      okText: downloaded ? 'Yes, close' : 'Close anyway',
      okButtonProps: { danger: true },
      cancelText: 'Keep them open',
      // A second Enter keeps the set.
      focusable: { autoFocusButton: 'cancel' },
      onOk: leave,
      afterClose: () => {
        asking.current = false;
      },
    });
  };

  const requestClose = () => {
    if (copied) {
      onClose();
      return;
    }
    ask(() => {
      dropSpare();
      onClose();
    });
  };

  const wentBack = useEffectEvent(() => {
    window.history.pushState(window.history.state, '');
    // Nothing to give up until the answer is here.
    if (!issued) return;
    ask(() => {
      spare.current = false;
      onClose();
      // Past the spare entry and the page the set was shown on.
      window.history.go(-2);
    });
  });

  const holding = !copied && (pending || !!issued);

  useEffect(() => {
    if (!holding) {
      dropSpare();
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const back = () => wentBack();
    if (!spare.current) {
      window.history.pushState(window.history.state, '');
      spare.current = true;
    }
    window.addEventListener('beforeunload', warn);
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('popstate', back);
    };
  }, [holding]);

  if (!issued) return null;

  return (
    <Modal
      title="Your recovery tokens"
      open
      width={720}
      onCancel={requestClose}
      mask={{ closable: false }}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span
            role="status"
            className="mr-auto text-sm text-foreground-muted dark:text-dark-foreground-muted"
          >
            {(copied && 'Copied to the clipboard.') ||
              (downloaded && 'Download requested. Check the file was saved.')}
          </span>
          <Button
            onClick={() => {
              download(issued, replaces);
              setDownloaded(true);
            }}
          >
            Download
          </Button>
          <Button type="primary" onClick={requestClose}>
            Done
          </Button>
        </div>
      }
    >
      <p>{WHAT_FOR}</p>
      <p>
        Keep them in a password manager or offline, away from this deployment.
        This is the only time they are shown.
      </p>
      {!issued.live && (
        <HeldNotice
          pending={issued.git.pending}
          replaces={replaces}
          onCopy={() => setCopied(false)}
        />
      )}
      {issued.live && replaces && <p>The old set no longer works.</p>}
      <CopyCodeBlock
        code={issued.tokens.join('\n')}
        className="max-h-72 overflow-y-auto text-xs"
        onCopy={() => setCopied(true)}
        copyFailedText="Couldn't copy. Use Download."
      />
    </Modal>
  );
};
