import {
  AwaitingReviewNote,
  REVIEW_DETAIL,
} from '@/core/components/AwaitingReview';
import { RbacProtected } from '@/core/components/RbacProtected';
import { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
import { Modal } from '@/core/components/Modal';
import type { ReviewFields } from '@/core/config/api/client.types';
import { usePreventNavigate } from '@/core/hooks/usePreventNavigate';
import { IconChevronDown, IconChevronUp, IconEdit } from '@repo/dfe-icons';
import { Button, Tag } from 'antd';
import { useRef, useState } from 'react';
import type { TDestinationHeld } from '.';
import { DeleteAlertModal } from './DeleteAlertModal';
import { RemoveFromHuntModal } from './RemoveFromHuntModal';
import { UpdateAlertForm } from './UpdateAlertForm';

const dataListTermStyle =
  'font-medium text-foreground/40 dark:text-dark-foreground/40';
const EmptyData = () => (
  <span className="text-foreground/40 dark:text-dark-foreground/40">None</span>
);

const SERVICE_NAMES: Record<string, string> = {
  discord: 'Discord',
  form: 'Webhook',
  forms: 'Webhook',
  json: 'Webhook',
  jsons: 'Webhook',
  mailto: 'Email',
  mailtos: 'Email',
  msteams: 'Microsoft Teams',
  pagerduty: 'PagerDuty',
  slack: 'Slack',
  tgram: 'Telegram',
  workflows: 'Microsoft Teams',
  xml: 'Webhook',
  xmls: 'Webhook',
};

const storedAddress = (scheme: string | undefined) =>
  scheme
    ? `${SERVICE_NAMES[scheme] ?? scheme}, stored and hidden`
    : 'Stored and hidden';

export const AlertCard = ({
  alert,
  huntName,
  onHeld,
}: {
  alert: TAlertListResponseItem;
  huntName: string;
  onHeld: (held: TDestinationHeld) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [typed, setTyped] = useState(false);
  const [saving, setSaving] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const { name, pending_change, hunts = [] } = alert;
  // Every stored destination has a scheme, so one without is deleted and only its name is left.
  const deleted = Boolean(pending_change) && !alert.url_scheme;
  const { confirmLeave } = usePreventNavigate({
    enabled: typed && !deleted,
    blockBrowserBack: false,
    modal: {},
  });
  const waitingDetail =
    pending_change === 'remove'
      ? REVIEW_DETAIL[deleted ? 'alertDeleted' : 'alertRemove']
      : REVIEW_DETAIL[deleted ? 'alertDeletedAdd' : 'alertAdd'];

  const closeForm = () => {
    setIsEditing(false);
    setTyped(false);
    setSaving(false);
  };
  const backToEdit = () => {
    closeForm();
    editButton.current?.focus();
  };
  // Asks first where something is typed, and waits out a running save.
  const cancelEdit = () => {
    if (!saving) confirmLeave(backToEdit);
  };
  const removeHeld = (review: ReviewFields) =>
    onHeld({ name, detail: REVIEW_DETAIL.alertRemove, review });

  return (
    <div className="border rounded-lg border-foreground/10 dark:border-dark-foreground/10">
      <div className="flex flex-wrap items-center gap-2 p-2">
        <div className="flex flex-wrap items-center gap-2 mr-auto min-w-0">
          {deleted ? (
            <span className="font-medium break-all">{name}</span>
          ) : (
            <button
              type="button"
              className="flex items-center gap-2 min-w-0 text-left"
              aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? <IconChevronUp /> : <IconChevronDown />}
              <span className="font-medium break-all">{name}</span>
            </button>
          )}
          {deleted ? (
            <Tag>Deleted</Tag>
          ) : (
            <Tag>{alert.enabled ? 'Enabled' : 'Disabled'}</Tag>
          )}
          {pending_change && <Tag color="warning">Waiting for review</Tag>}
        </div>
        {!deleted && (
          <div className="flex flex-wrap items-center gap-2">
            <RbacProtected action={RbacProtected.rbacActions.alert_write}>
              <RbacProtected.Unrestricted>
                <Button
                  ref={editButton}
                  size="small"
                  aria-label={`Edit ${name}`}
                  icon={<IconEdit />}
                  onClick={() => setIsEditing(true)}
                >
                  Edit
                </Button>
              </RbacProtected.Unrestricted>
            </RbacProtected>
            {/* One still waiting to join or leave has nothing to take off. */}
            {!pending_change && (
              <RemoveFromHuntModal
                name={name}
                huntName={huntName}
                onHeld={removeHeld}
              />
            )}
            <DeleteAlertModal
              name={name}
              huntName={huntName}
              onHeld={removeHeld}
            />
          </div>
        )}
      </div>

      {pending_change && (
        <div className="px-2 pb-2">
          <AwaitingReviewNote detail={waitingDetail} review={alert} />
        </div>
      )}

      {open && !deleted && (
        <div className="border-t border-foreground/10 dark:border-dark-foreground/10 p-2">
          <dl className="grid grid-cols-[110px_1fr] gap-x-6 gap-y-1 break-words">
            <dt className={dataListTermStyle}>URL:</dt>
            <dd>{storedAddress(alert.url_scheme)}</dd>
            <dt className={dataListTermStyle}>Description:</dt>
            <dd>{alert.description || <EmptyData />}</dd>
            <dt className={dataListTermStyle}>Used by:</dt>
            <dd>{hunts.length > 0 ? hunts.join(', ') : <EmptyData />}</dd>
          </dl>
        </div>
      )}
      {/* A dialog, so the hunt list can't be reached while something is typed. */}
      <Modal
        destroyOnHidden
        title={`Edit ${name}`}
        open={isEditing && !deleted}
        closable={{ disabled: saving }}
        onCancel={cancelEdit}
        footer={null}
      >
        <UpdateAlertForm
          alert={alert}
          huntName={huntName}
          onSaved={backToEdit}
          onCancel={cancelEdit}
          onTyped={() => setTyped(true)}
          onBusy={setSaving}
        />
      </Modal>
    </div>
  );
};
