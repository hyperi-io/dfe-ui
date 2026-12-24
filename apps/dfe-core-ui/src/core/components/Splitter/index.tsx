'use client';

import { cn } from '@/core/utils/style';
import { Splitter as AntdSplitter, type SplitterProps } from 'antd';
import { FC, useLayoutEffect, useRef, useState } from 'react';

/** Narrower than this, a 220px list and its bar leave the detail under 420px. */
export const STACK_BELOW = 672;

/**
 * A stacked list takes the height of its rows, and its own scroll box is capped
 * with a floor of 13rem, which holds a filter header and three two-line rows.
 */
const STACKED_LIST = [
  'w-full grow-0! shrink-0! basis-auto!',
  '[&_.overflow-y-auto]:h-auto!',
  '[&_.overflow-y-auto]:max-h-[max(calc(40vh-9rem),13rem)]!',
].join(' ');

/**
 * A stacked detail has its own floor and one field to a row in every field list.
 * Its root box takes its content's height, so the pane scrolls to the foot.
 */
const STACKED_DETAIL = [
  'w-full min-h-64 grow! basis-0! border-t border-foreground/15 pt-4 dark:border-dark-foreground/15',
  '[&>div]:h-auto! [&>div]:max-h-none!',
  '@container/detail',
  '[&_dl]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]',
  '[&_dd]:col-auto [&_dd]:[overflow-wrap:anywhere]',
].join(' ');

/** Whether the box holding the panes is too narrow to set them side by side. */
const useStacked = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      // A hidden box reports no width, which says nothing about its room
      const width = entry?.contentRect.width;
      if (width) setStacked(width < STACK_BELOW);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { ref, stacked };
};

interface CustomSplitterProps extends SplitterProps {
  leftPanelContent: React.ReactNode;
  rightPanelContent: React.ReactNode;
}

const SplitterWrapper: FC<CustomSplitterProps> = ({
  className,
  leftPanelContent,
  rightPanelContent,
  ...props
}) => {
  const { ref, stacked } = useStacked();

  return (
    <div
      ref={ref}
      className="relative h-full w-full min-w-0"
      data-layout={stacked ? 'stacked' : 'side-by-side'}
    >
      {/*
        Stacked by CSS: antd keeps pane sizes in pixels measured along one
        axis, and remounting it would drop what the panes hold.
      */}
      <AntdSplitter
        className={cn(
          '[&_.ant-splitter-bar]:px-4',
          // Out of flow, so panes taller than the window scroll here as one
          stacked &&
            'absolute! inset-0 overflow-y-auto flex-col! gap-4 [&>.ant-splitter-bar]:hidden',
          className,
        )}
        {...props}
      >
        {/* antd does not clamp defaultSize to min, so the floor is CSS: a tree row needs room for its name at laptop width. */}
        <AntdSplitter.Panel
          min="12%"
          max="30%"
          defaultSize="20%"
          className={stacked ? STACKED_LIST : 'min-w-[220px]'}
        >
          {leftPanelContent}
        </AntdSplitter.Panel>
        <AntdSplitter.Panel className={stacked ? STACKED_DETAIL : undefined}>
          {rightPanelContent}
        </AntdSplitter.Panel>
      </AntdSplitter>
    </div>
  );
};

export const Splitter = Object.assign(SplitterWrapper, {
  Panel: AntdSplitter.Panel,
});
