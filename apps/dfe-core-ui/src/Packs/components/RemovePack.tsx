import { PlanReport } from '@/Packs/components/PlanReport';
import { Refusal } from '@/Packs/components/Refusal';
import {
  isUnanswered,
  useRemovalPlan,
  useWritePack,
} from '@/Packs/hooks/write';
import { packTitle, type PackDetail } from '@/Packs/utils/pack';
import { Button, Spin } from 'antd';

export const RemovePack = ({
  pack,
  blocked,
  onClose,
  onRemoved,
}: {
  pack: PackDetail;
  blocked: boolean;
  onClose: () => void;
  onRemoved: () => void;
}) => {
  const plan = useRemovalPlan(pack.name, [
    pack.installed_version,
    pack.orgs,
    pack.objects,
  ]);
  const write = useWritePack(pack.name, packTitle(pack));

  return (
    <div className="flex flex-col gap-3">
      {plan.isFetching && (
        <div className="flex items-center gap-2">
          <Spin /> Working out what would be removed. Nothing is removed yet.
        </div>
      )}
      <Refusal error={plan.error} />
      {plan.data && <PlanReport plan={plan.data} />}
      <Refusal error={write.error} />
      <div className="flex justify-end gap-2">
        <Button disabled={write.isPending} onClick={onClose}>
          Cancel
        </Button>
        {plan.error ? (
          <Button onClick={() => void plan.refetch()}>Check again</Button>
        ) : (
          <Button
            type="primary"
            danger
            loading={write.isPending}
            disabled={
              blocked || write.isPending || plan.isFetching || !plan.data
            }
            onClick={() =>
              write.mutate(
                { change: 'remove', body: { parameters: {} } },
                {
                  onSuccess: onRemoved,
                  onError: (error) => {
                    if (isUnanswered(error)) onClose();
                  },
                },
              )
            }
          >
            Remove
          </Button>
        )}
      </div>
    </div>
  );
};
