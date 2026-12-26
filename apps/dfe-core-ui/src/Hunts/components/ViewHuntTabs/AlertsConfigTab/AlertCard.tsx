import { RbacProtected } from '@/core/components/RbacProtected';
import { SimpleCollapse } from '@/core/components/SimpleCollapse';
import { TAlertListResponseItem } from '@/Hunts/hooks/useFetchInfiniteFilteredAlerts/types';
import { IconEdit } from '@repo/dfe-icons';
import { Button, Tag } from 'antd';
import { useState } from 'react';
import { DeleteAlertModal } from './DeleteAlertModal';
import { UpdateAlertForm } from './UpdateAlertForm';

const dataListTermStyle =
  'font-medium text-foreground/40 dark:text-dark-foreground/40';
const EmptyData = () => (
  <span className="text-foreground/40 dark:text-dark-foreground/40">None</span>
);
export const AlertCard = ({ alert }: { alert: TAlertListResponseItem }) => {
  const [isEditing, setIsEditing] = useState(false);
  const title = alert.enabled ? (
    alert.name
  ) : (
    <span className="flex items-center gap-2">
      {alert.name}
      <Tag>Disabled</Tag>
    </span>
  );

  return (
    <div className="border rounded-lg border-foreground/10 dark:border-dark-foreground/10">
      {/* A closed card mounts nothing, so its form reads no destination until opened. */}
      <SimpleCollapse className="border-none" destroyOnClose title={title}>
        {() => (
          <div className="flex flex-col gap-2">
            <div className="flex justify-end gap-2">
              <RbacProtected action={RbacProtected.rbacActions.alert_write}>
                <RbacProtected.Unrestricted>
                  <Button
                    type="link"
                    aria-label={`Edit ${alert.name}`}
                    aria-pressed={isEditing}
                    icon={<IconEdit />}
                    onClick={() => setIsEditing(!isEditing)}
                  />
                </RbacProtected.Unrestricted>
              </RbacProtected>
              <DeleteAlertModal name={alert.name} />
            </div>

            {isEditing && (
              <UpdateAlertForm
                alert={alert}
                onSaved={() => setIsEditing(false)}
              />
            )}
            {!isEditing && (
              <dl className="grid grid-cols-[110px_1fr] lg:grid-cols-[110px_1fr_110px_1fr] gap-x-6 gap-y-1 break-words">
                <dt className={dataListTermStyle}>Name:</dt>
                <dd>{alert.name || <EmptyData />}</dd>
                <dt className={dataListTermStyle}>URL:</dt>
                <dd>
                  {alert.url_scheme
                    ? `${alert.url_scheme} address set, not shown`
                    : 'Set, not shown'}
                </dd>
                <dt className={dataListTermStyle}>Description:</dt>
                <dd>{alert.description || <EmptyData />}</dd>
                <dt className={dataListTermStyle}>Enabled:</dt>
                <dd>{alert.enabled ? 'Enabled' : 'Disabled'}</dd>
              </dl>
            )}
          </div>
        )}
      </SimpleCollapse>
    </div>
  );
};
