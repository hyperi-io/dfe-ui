import { NotificationCard } from '@/core/components/NotificationCard';
import { Table } from '@/core/components/Table';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import { usePacks } from '@/Packs/hooks/packs';
import {
  byUrgency,
  packState,
  packTitle,
  type PackSummary,
} from '@/Packs/utils/pack';
import {
  FIT_TABLE,
  LoadError,
  NarrowOnly,
  Reading,
  TextLink,
} from '@/Packs/utils/shared';
import { Tag } from 'antd';

export const PackList = ({ onOpen }: { onOpen: (name: string) => void }) => {
  const packs = usePacks();
  const administered = useAdministeredOrg();

  const failed = packs.error && (
    <LoadError
      what="the packs"
      error={packs.error}
      onRetry={() => void packs.refetch()}
    />
  );
  if (!packs.data) {
    return failed || <Reading failure={packs.failureReason} />;
  }

  return (
    <div className="flex flex-col gap-2">
      {failed}
      {packs.data.length === 0 ? (
        <NotificationCard
          type="info"
          title="No pack to show"
          description={
            administered
              ? 'No pack is installed for your organisation.'
              : 'This engine ships no packs.'
          }
        />
      ) : (
        <Table<PackSummary>
          {...FIT_TABLE}
          dataSource={byUrgency(packs.data)}
          rowKey="name"
          pagination={false}
          columns={[
            {
              title: 'Name',
              render: (_, pack) => (
                <div className="max-w-prose whitespace-normal">
                  <TextLink onClick={() => onOpen(pack.name)}>
                    {packTitle(pack)}
                  </TextLink>
                  <p className="m-0">{pack.summary}</p>
                  {pack.problem && <p className="m-0">{pack.problem}</p>}
                  <NarrowOnly>{pack.orgs.join(', ')}</NarrowOnly>
                </div>
              ),
            },
            {
              title: 'State',
              render: (_, pack) => {
                const { label, color } = packState(pack);
                return <Tag color={color}>{label}</Tag>;
              },
            },
            {
              title: 'Installed version',
              render: (_, pack) => pack.installed_version,
            },
            {
              title: 'Organisations',
              responsive: ['lg'],
              render: (_, pack) => pack.orgs.join(', '),
            },
          ]}
        />
      )}
    </div>
  );
};
