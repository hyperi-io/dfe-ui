'use client';

import { cn } from '@/core/utils/style';
import { Splitter as AntdSplitter, type SplitterProps } from 'antd';
import { FC, useLayoutEffect, useRef, useState } from 'react';

/** Narrower than this, a 220px list and its bar leave the detail under 420px. */
export const STACK_BELOW = 672;

/** Holds a list's own scroll box inside the stacked pane, so one thing scrolls. */
const STACKED_LIST = [
  'w-full max-h-2/5 grow-0! basis-auto!',
  '[&_.overflow-y-auto]:max-h-[calc(40vh-9rem)]!',
  '[&_.overflow-y-auto]:min-h-24',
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
      className="h-full w-full min-w-0"
      data-layout={stacked ? 'stacked' : 'side-by-side'}
    >
      {/*
        Stacked by CSS: antd keeps pane sizes in pixels measured along one
        axis, and remounting it would drop what the panes hold.
      */}
      <AntdSplitter
        className={cn(
          '[&_.ant-splitter-bar]:px-4',
          stacked && 'flex-col! gap-4 [&>.ant-splitter-bar]:hidden',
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
        <AntdSplitter.Panel
          className={
            stacked
              ? 'w-full min-h-0 grow! basis-0! border-t border-foreground/15 pt-4 dark:border-dark-foreground/15'
              : undefined
          }
        >
          {rightPanelContent}
        </AntdSplitter.Panel>
      </AntdSplitter>
    </div>
  );
};

export const Splitter = Object.assign(SplitterWrapper, {
  Panel: AntdSplitter.Panel,
});
