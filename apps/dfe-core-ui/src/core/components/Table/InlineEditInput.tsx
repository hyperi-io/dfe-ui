import { cn } from '@/core/utils/style';
import { IconCheck, IconEdit, IconX } from '@repo/dfe-icons';
import { Button, Input, InputProps } from 'antd';
import { ChangeEvent, useEffect, useRef, useState } from 'react';

interface InlineEditInputProps extends InputProps {
  initialValue?: string;
  editable?: boolean;
  defaultEditing?: boolean;
  onEdit?: () => void;
  /** Takes each keystroke, so a submit can't miss an unaccepted draft. */
  acceptOnChange?: boolean;
  classNames?: {
    input?: string;
    editContainer?: string;
    cancelButton?: string;
    acceptButton?: string;
    labelContainer?: string;
    editButton?: string;
    label?: string;
  };
}

const transformLabel = (label: string) => {
  return label ? (
    label
  ) : (
    <span className="text-foreground/40 dark:text-dark-foreground/40">
      None
    </span>
  );
};

const valueSignature = (v: unknown) =>
  v === undefined || v === null
    ? ''
    : typeof v === 'string' || typeof v === 'number'
      ? String(v)
      : JSON.stringify(v);

export const InlineEditInput = ({
  value: propValue,
  initialValue = '',
  onChange,
  onEdit,
  editable = true,
  defaultEditing = false,
  classNames,
  acceptOnChange = false,
  ...props
}: InlineEditInputProps) => {
  const resolved = (propValue ?? initialValue ?? '') as string;
  const [isEditing, setIsEditing] = useState(defaultEditing);
  const [draft, setDraft] = useState(resolved);
  const beforeEditRef = useRef(resolved);
  const prevHadErrorRef = useRef(false);

  const resolvedSigRef = useRef<string | null>(null);
  const resolvedSig = valueSignature(resolved);
  useEffect(() => {
    if (resolvedSigRef.current === null) {
      resolvedSigRef.current = resolvedSig;
      return;
    }
    if (resolvedSigRef.current === resolvedSig) {
      return;
    }
    resolvedSigRef.current = resolvedSig;
    queueMicrotask(() => setDraft(resolved));
    if (!acceptOnChange) queueMicrotask(() => setIsEditing(false));
  }, [acceptOnChange, resolved, resolvedSig]);

  const commit = (value: string) =>
    onChange?.({ target: { value } } as ChangeEvent<HTMLInputElement>);

  const handleUpdateValue = () => {
    commit(draft);
    setIsEditing(false);
  };

  const handleCancel = () => {
    if (acceptOnChange) commit(beforeEditRef.current);
    // The refusal went with its draft, so the next edit clearing it closes nothing.
    prevHadErrorRef.current = false;
    setIsEditing(false);
  };

  const handleEdit = () => {
    if (!editable) return;
    setDraft(resolved);
    beforeEditRef.current = resolved;
    setIsEditing(true);
    onEdit?.();
  };

  // Edge-trigger validation UI: reopen when an error appears; dismiss editor when errors clear after promotion / fix.
  const hasError = props['aria-invalid'] === 'true';
  useEffect(() => {
    if (hasError && !prevHadErrorRef.current) {
      queueMicrotask(() => setIsEditing(true));
    }
    if (!hasError && prevHadErrorRef.current && !acceptOnChange) {
      queueMicrotask(() => setIsEditing(false));
    }
    prevHadErrorRef.current = hasError;
  }, [acceptOnChange, hasError]);

  return (
    <>
      {isEditing ? (
        <div
          className={cn('flex items-center gap-x-1', classNames?.editContainer)}
        >
          <Input
            {...props}
            className={cn('w-full', classNames?.input)}
            size="small"
            onChange={(e) => {
              setDraft(e.target.value);
              if (acceptOnChange) commit(e.target.value);
            }}
            value={draft}
            allowClear
          />
          <Button
            aria-label="Cancel"
            className={classNames?.cancelButton}
            icon={<IconX />}
            size="small"
            type="text"
            onClick={handleCancel}
          />
          <Button
            aria-label="Accept"
            className={classNames?.acceptButton}
            disabled={props.disabled || !editable || undefined}
            icon={<IconCheck />}
            size="small"
            type="text"
            onClick={handleUpdateValue}
          />
        </div>
      ) : (
        <div
          className={cn(
            'flex items-center gap-x-1',
            classNames?.labelContainer,
          )}
        >
          {editable && (
            <Button
              aria-label="Edit"
              className={classNames?.editButton}
              // Opening the editor resets the caller's write, which would drop its answer.
              disabled={props.disabled || undefined}
              icon={<IconEdit />}
              size="small"
              type="text"
              onClick={handleEdit}
            />
          )}
          <div className={classNames?.label}>{transformLabel(resolved)}</div>
        </div>
      )}
    </>
  );
};
