import { Button, Card } from 'antd';

export const ClickawayModal = ({
  onOk,
  onCancel,
  onOutsideClick,
  title = 'Potential data loss warning',
  message = 'Closing now may discard unsaved data.',
  confirmLabel = 'Discard',
  cancelLabel = 'Keep editing',
}: {
  onOk: () => void;
  onCancel: () => void;
  /** A click on the backdrop. The backdrop takes every click, so nothing behind the warning can be used while it shows. */
  onOutsideClick?: () => void;
  title?: string;
  message?: React.ReactNode | string;
  confirmLabel?: string;
  cancelLabel?: string;
}) => {
  return (
    <div
      data-clickaway-backdrop
      className="bg-black/30 dark:bg-black/60 fixed inset-0 flex items-center justify-center"
      style={{ zIndex: 2000 }}
      onClick={onOutsideClick}
    >
      <Card
        data-clickaway-card
        className="pointer-events-auto"
        classNames={{ body: 'flex flex-col gap-2 p-4' }}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="text-lg font-bold">{title}</span>
        <p>{message}</p>

        <div className="flex gap-2 justify-end mt-4">
          <Button htmlType="button" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button danger type="primary" htmlType="button" onClick={onOk}>
            {confirmLabel}
          </Button>
        </div>
      </Card>
    </div>
  );
};
