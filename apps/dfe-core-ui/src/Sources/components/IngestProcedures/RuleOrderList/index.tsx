'use client';

import { awaitsReview } from '@/core/components/AwaitingReview';
import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { NotificationCard } from '@/core/components/NotificationCard';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { IngestWriteRefusal } from '@/Sources/components/IngestRules/IngestWriteRefusal';
import { IngestWriteResult } from '@/Sources/components/IngestRules/IngestWriteResult';
import {
  TRuleBlock,
  TRuleTarget,
} from '@/Sources/hooks/useFetchRuleBlocks/types';
import { useReorderRuleBlocks } from '@/Sources/hooks/useReorderRuleBlocks';
import { Button } from 'antd';
import { useMemo, useState } from 'react';
import { RbacOrderList } from './RbacOrderList';
import { moveId, sameOrder } from './RuleOrderList.helpers';

/** About three blocks, however short the window is. */
const LIST_FLOOR_PX = 160;

interface RuleOrderListProps {
  target: TRuleTarget;
  title: string;
  description: string;
  blocks: TRuleBlock[];
  etag: string | null;
  titleOf: (block: TRuleBlock) => string;
  nameOf: (id: string) => string;
  onReload: () => Promise<{ isError: boolean }>;
  isReloading: boolean;
  /** The last read failed, so the order may be out of date. */
  stale?: boolean;
  componentHeight?: {
    initialOffset: number;
  };
}

export const RuleOrderList = ({
  target,
  title,
  description,
  blocks,
  etag,
  titleOf,
  nameOf,
  onReload,
  isReloading,
  stale = false,
  componentHeight: componentHeightProp = {
    initialOffset: 0,
  },
}: RuleOrderListProps) => {
  const serverIds = useMemo(() => blocks.map((block) => block.id), [blocks]);
  // The reader's order, with the order and revision it was made from.
  const [draft, setDraft] = useState<{
    ids: string[];
    from: string[];
    etag: string | null;
  } | null>(null);
  const [sentIds, setSentIds] = useState<string[]>([]);
  // A draft only stands while it names the blocks the engine has.
  const standing =
    draft &&
    draft.ids.length === serverIds.length &&
    draft.ids.every((id) => serverIds.includes(id))
      ? draft
      : null;
  const draftIds = standing?.ids ?? serverIds;
  const { mutate, isPending, error, reset, data } = useReorderRuleBlocks({
    // A list reordered elsewhere since the first move sends the old revision, which the engine refuses.
    etag:
      standing && !sameOrder(standing.from, serverIds) ? standing.etag : etag,
    onSuccess: () => setDraft(null),
  });

  const byId = new Map(blocks.map((block) => [block.id, block]));
  const ordered = draftIds
    .map((id) => byId.get(id))
    .filter((block): block is TRuleBlock => !!block);
  const isDirty = !sameOrder(draftIds, serverIds);
  const movable = ordered.filter((block) => !block.pinned);

  // A held order that the engine now reads back has been merged.
  const merged =
    !!data &&
    awaitsReview(data) &&
    sameOrder(
      sentIds,
      blocks.filter((block) => !block.pinned).map((block) => block.id),
    );

  const handleReload = () => {
    void onReload().then(({ isError }) => {
      if (isError) return;
      setDraft(null);
      reset();
    });
  };

  const handleSave = () => {
    const ids = movable.map((block) => block.id);
    setSentIds(ids);
    mutate({ target, blocks: ids });
  };

  const dirtyHeightOffset = isDirty ? 50 : 0;
  const errorHeightOffset = error ? 100 : 0;
  const resultHeightOffset = data && !isDirty && !merged ? 62 : 0;

  const { componentHeight } = useSetComponentHeight({
    offset:
      componentHeightProp?.initialOffset +
      dirtyHeightOffset +
      errorHeightOffset +
      resultHeightOffset,
  });
  return (
    <section
      aria-labelledby={`rule-order-${target}`}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h3 id={`rule-order-${target}`} className="m-0 text-sm font-semibold">
          {title}
        </h3>
        <p className="m-0 text-sm text-foreground/60 dark:text-dark-foreground/60">
          {description}
        </p>
      </div>

      {isDirty && (
        <NotificationCard
          type="info"
          description={
            etag
              ? 'This order is not saved yet.'
              : 'The engine sent no revision this console can read, so the order cannot be saved.'
          }
          action={
            <div className="flex items-center justify-end gap-2">
              <Button
                onClick={() => {
                  setDraft(null);
                  reset();
                }}
                disabled={isPending}
              >
                Discard
              </Button>
              <Button
                type="primary"
                onClick={handleSave}
                loading={isPending}
                disabled={!etag || stale}
              >
                Save order
              </Button>
            </div>
          }
        />
      )}

      {error ? (
        <IngestWriteRefusal
          error={error}
          sentIds={sentIds}
          nameOf={nameOf}
          onReload={handleReload}
          isReloading={isReloading}
        />
      ) : (
        data &&
        !isDirty &&
        !merged && <IngestWriteResult result={data} savedWhat="Order" />
      )}

      {movable.length === 0 && (
        <p className="m-0 text-sm text-foreground/60 dark:text-dark-foreground/60">
          No block here can move: only the default runs.
        </p>
      )}

      {/* In one column the page scrolls, so the list takes its own height */}
      <CustomScrollbar
        height={Math.max(componentHeight, LIST_FLOOR_PX)}
        className="@max-xl:h-auto! @max-xl:max-h-none!"
      >
        <RbacOrderList
          label={`${title} order`}
          ordered={ordered}
          titleOf={titleOf}
          isPending={isPending || stale}
          changed={isDirty}
          onMove={(from, to) => {
            reset();
            const ids = moveId(draftIds, from, to);
            setDraft(
              sameOrder(ids, serverIds)
                ? null
                : {
                    ids,
                    from: standing?.from ?? serverIds,
                    etag: standing ? standing.etag : etag,
                  },
            );
          }}
        />
      </CustomScrollbar>
    </section>
  );
};
