import { cn } from '@/core/utils/style';
import { IconCheck, IconEdit, IconX } from '@repo/dfe-icons';
import { Button, Select, SelectProps, Tag } from 'antd';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';

interface InlineEditSelectProps extends Omit<SelectProps, 'classNames'> {
  initialValue?: string;
  editable?: boolean;
  defaultEditing?: boolean;
  onEdit?: () => void;
  classNames?: {
    select?: string;
    editContainer?: string;
    cancelButton?: string;
    acceptButton?: string;
    labelContainer?: string;
    editButton?: string;
    label?: string;
  };
  component?: React.ComponentType<SelectProps>;
  /** Takes an option as it is picked, so a submit can't miss an unaccepted one. */
  acceptOnChange?: boolean;
  /** What the cell shows for its value while it isn't being edited. */
  renderLabel?: (value: SelectProps['value']) => React.ReactNode;
}

const valueSignature = (v: unknown) =>
  v === undefined || v === null
    ? ''
    : typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
      ? String(v)
      : JSON.stringify(v);

const transformLabel = (label: string | string[]) => {
  if (Array.isArray(label) && label.length === 0) {
    return (
      <span className="text-foreground/40 dark:text-dark-foreground/40">
        None
      </span>
    );
  }

  if (Array.isArray(label) && label.length > 0) {
    return label?.map((item: string) => <Tag key={item}>{item}</Tag>);
  }

  return label ? (
    label
  ) : (
    <span className="text-foreground/40 dark:text-dark-foreground/40">
      None
    </span>
  );
};

export const InlineEditSelect = ({
  classNames,
  onEdit,
  value: propValue,
  initialValue,
  onChange,
  editable = true,
  options,
  defaultEditing = false,
  acceptOnChange = false,
  allowClear = true,
  component: Component = Select,
  renderLabel = transformLabel,
  ...props
}: InlineEditSelectProps) => {
  const resolved = propValue ?? initialValue;
  const [isEditing, setIsEditing] = useState(defaultEditing);
  const [draft, setDraft] = useState(resolved);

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
    queueMicrotask(() => setIsEditing(false));
  }, [resolved, resolvedSig]);

  const [search, setSearch] = useState('');
  const filteredOptions = useMemo(() => {
    return options?.filter((option) =>
      option?.label?.toString().toLowerCase().includes(search.toLowerCase()),
    );
  }, [options, search]);

  const accept = (value: SelectProps['value']) => {
    onChange?.({ target: { value } } as ChangeEvent<HTMLInputElement>);
    setSearch('');
    setIsEditing(false);
  };

  const handleCancel = () => {
    setSearch('');
    setIsEditing(false);
  };

  const handleEdit = () => {
    if (!editable) return;
    setDraft(resolved);
    setIsEditing(true);
    onEdit?.();
  };

  const hasError = props['aria-invalid'] === 'true';
  const prevHadErrorRef = useRef(false);
  useEffect(() => {
    if (hasError && !prevHadErrorRef.current) {
      queueMicrotask(() => setIsEditing(true));
    }
    if (!hasError && prevHadErrorRef.current) {
      queueMicrotask(() => setIsEditing(false));
    }
    prevHadErrorRef.current = hasError;
  }, [hasError]);

  return (
    <>
      {isEditing ? (
        <div
          className={cn('flex items-center gap-x-1', classNames?.editContainer)}
        >
          <Component
            {...props}
            className={cn('w-full max-w-96', classNames?.select)}
            size="small"
            onChange={acceptOnChange ? accept : (v) => setDraft(v)}
            value={draft}
            options={filteredOptions}
            showSearch={{
              onSearch: setSearch,
            }}
            allowClear={allowClear}
          />
          <Button
            aria-label="Cancel"
            className={classNames?.cancelButton}
            icon={<IconX />}
            size="small"
            type="text"
            onClick={handleCancel}
          />
          {!acceptOnChange && (
            <Button
              aria-label="Accept"
              className={classNames?.acceptButton}
              icon={<IconCheck />}
              size="small"
              type="text"
              onClick={() => accept(draft)}
            />
          )}
        </div>
      ) : (
        <div
          className={cn(
            'flex items-center gap-1 max-w-96',
            classNames?.labelContainer,
          )}
        >
          {editable && (
            <Button
              aria-label="Edit"
              className={classNames?.editButton}
              icon={<IconEdit />}
              size="small"
              type="text"
              onClick={handleEdit}
            />
          )}
          <div
            className={cn(
              'flex items-center gap-1 flex-wrap',
              classNames?.label,
            )}
          >
            {renderLabel(resolved)}
          </div>
        </div>
      )}
    </>
  );
};
