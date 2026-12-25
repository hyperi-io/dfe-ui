import { CopyCodeBlock } from '@/core/components/CopyCodeBlock';
import { Modal } from '@/core/components/Modal';
import type { TIssuedRecoveryTokens } from '@/core/hooks/useRecovery';
import { App, Button } from 'antd';
import { useEffect, useState } from 'react';
import { HeldNotice } from './HeldNotice';

const WHAT_FOR =
  'Each token signs in once, to create or reset a local admin and nothing else. Use one when no admin can sign in.';

const download = ({ tokens, issued_at }: TIssuedRecoveryTokens) => {
  const text = [
    `DFE recovery tokens for ${window.location.host}`,
    `Issued ${issued_at}`,
    WHAT_FOR,
    '',
    ...tokens,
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
 * The one time a set can be read. Until it is copied or downloaded, closing it
 * or leaving the page asks first. Mount it with a new set only.
 */
export const TokensModal = ({
  issued,
  replaces,
  onClose,
}: {
  issued: TIssuedRecoveryTokens;
  replaces: boolean;
  onClose: () => void;
}) => {
  const { modal } = App.useApp();
  const [saved, setSaved] = useState('');

  useEffect(() => {
    if (saved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saved]);

  const requestClose = () => {
    if (saved) {
      onClose();
      return;
    }
    modal.confirm({
      title: 'Close without saving the tokens?',
      content: 'They cannot be shown again.',
      okText: 'Close anyway',
      okButtonProps: { danger: true },
      cancelText: 'Keep them open',
      onOk: onClose,
    });
  };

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
            {saved}
          </span>
          <Button
            onClick={() => {
              download(issued);
              setSaved('Downloaded.');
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
      {!issued.live && <HeldNotice git={issued.git} replaces={replaces} />}
      {issued.live && replaces && <p>The old set no longer works.</p>}
      <CopyCodeBlock
        code={issued.tokens.join('\n')}
        className="max-h-72 overflow-y-auto text-xs"
        onCopy={() => setSaved('Copied to the clipboard.')}
      />
    </Modal>
  );
};
