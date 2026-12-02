import { useSubmitOnEnter } from '@/core/hooks/useSubmitOnEnter';
import { cn } from '@/core/utils/style';
import {
  Modal as AntdModal,
  Button,
  type ModalProps as AntdModalProps,
} from 'antd';
import { useRef } from 'react';

interface ModalProps extends AntdModalProps {
  onClose?: () => void;
  /** Enter anywhere in the open modal submits its form, as Enter in a field does. */
  submitOnEnter?: boolean;
}

export const Modal = ({
  open,
  onClose,
  onCancel,
  children,
  className,
  submitOnEnter = false,
  ...props
}: ModalProps) => {
  const body = useRef<HTMLDivElement>(null);
  useSubmitOnEnter({
    container: body,
    enabled: Boolean(open) && submitOnEnter,
  });

  const handleClose: AntdModalProps['onCancel'] = (event) => {
    event?.preventDefault();
    event?.stopPropagation();
    onCancel?.(event);
    onClose?.();
  };

  return (
    <AntdModal
      footer={
        <Button
          key="close"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onCancel?.(event as never);
            onClose?.();
          }}
        >
          Close
        </Button>
      }
      width={600}
      {...props}
      open={open}
      onCancel={handleClose}
    >
      <div
        ref={body}
        className={cn('flex flex-start flex-col gap-y-2 mt-4', className)}
      >
        {children}
      </div>
    </AntdModal>
  );
};
