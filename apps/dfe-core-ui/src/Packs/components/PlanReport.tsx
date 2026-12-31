import { NotificationCard } from '@/core/components/NotificationCard';
import { GROUP_TITLE, LIST } from '@/Packs/utils/looks';
import { byKind, kindWords, type PackChange } from '@/Packs/utils/pack';

type Item = NonNullable<PackChange['objects']>[number];

const ACTIONS: [Item['action'], string, string][] = [
  ['create', 'Will be created', 'Created'],
  ['update', 'Will be updated', 'Updated'],
  ['delete', 'Will be removed', 'Removed'],
  ['keep', 'Edited, so the edits stay', 'Edited, so the edits stayed'],
  [
    'release',
    'Stays, and is no longer part of the pack',
    'Left in place, and no longer part of the pack',
  ],
  ['missing', 'Deleted, so it stays deleted', 'Deleted, so it stayed deleted'],
  ['unchanged', 'No change', 'No change'],
];

/** What a group's title leaves out. */
const groupNote = (action: Item['action'], items: Item[]) => {
  const has = (kind: string) => items.some((item) => item.kind === kind);
  if (action === 'keep' && has('hunts')) {
    return "A hunt's organisations still follow the pack.";
  }
  if (action === 'release') {
    return 'To install the pack again, delete these first.';
  }
  const inConsole = has('console/dashboards') || has('console/searches');
  if ((action === 'update' || action === 'delete') && inConsole) {
    return 'A dashboard or search edited in the console stays as edited.';
  }
  return null;
};

const Names = ({ items }: { items: Item[] }) => (
  <ul className={LIST}>
    {byKind(items).map((group) => (
      <li key={group.kind} className="wrap-anywhere">
        {kindWords(group.kind)}:{' '}
        {group.items.map(({ name }) => name).join(', ')}
        {group.items.map(
          ({ name, differs }) =>
            !!differs?.length && (
              <div key={name}>
                {name} differs at {differs.join(', ')}
              </div>
            ),
        )}
      </li>
    ))}
  </ul>
);

/** The objects of an answer under what happens to them, or what did once `done`. */
export const ChangedObjects = ({
  objects,
  done,
}: {
  objects: Item[];
  done?: boolean;
}) =>
  ACTIONS.map(([action, coming, past]) => {
    const items = objects.filter((item) => item.action === action);
    const note = groupNote(action, items);
    return (
      !!items.length && (
        <div key={action}>
          <h4 className={GROUP_TITLE}>{done ? past : coming}</h4>
          <Names items={items} />
          {note && <p className="m-0">{note}</p>}
        </div>
      )
    );
  });

export const PlanReport = ({ plan }: { plan: PackChange }) => (
  <section aria-label="Plan" className="flex flex-col gap-2">
    {!!plan.warnings?.length && (
      <NotificationCard
        type="warning"
        title="Before you go ahead"
        description={plan.warnings.map((warning) => (
          <p key={warning} className="m-0">
            {warning}
          </p>
        ))}
      />
    )}
    {!plan.changed && <p className="m-0">There is nothing to change.</p>}
    {plan.changed && <ChangedObjects objects={plan.objects ?? []} />}
    {plan.objects?.some(
      ({ kind, action }) => kind === 'sources' && action === 'delete',
    ) && (
      <p className="m-0 font-medium">
        Records sent to a removed source and not yet loaded into its table are
        lost.
      </p>
    )}
    {plan.change === 'remove' && (
      <p className="m-0">
        Tables and their rows stay, and so do Kafka topics.
        {!!plan.topics_left?.length &&
          ` Topics left: ${plan.topics_left.join(', ')}.`}
      </p>
    )}
  </section>
);
