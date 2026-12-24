import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Splitter, STACK_BELOW } from '.';

const observed = new Map<Element, ResizeObserverCallback>();

class SizedResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(node: Element) {
    observed.set(node, this.callback);
  }
  unobserve() {}
  disconnect() {}
}

const renderPanes = () => {
  const { container } = render(
    <Splitter
      leftPanelContent={<p>List</p>}
      rightPanelContent={<input aria-label="Detail" />}
    />,
  );
  const box = container.firstElementChild;
  if (!box) throw new Error('nothing rendered');

  const resize = (width: number) =>
    act(() => {
      observed.get(box)?.(
        [{ contentRect: { width } } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    });
  const panes = () => box.querySelector('.ant-splitter');

  return { box, panes, resize };
};

describe('Splitter', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', SizedResizeObserver));
  afterEach(() => {
    observed.clear();
    vi.unstubAllGlobals();
  });

  it.each([
    { width: 272, layout: 'stacked' },
    { width: STACK_BELOW - 1, layout: 'stacked' },
    { width: STACK_BELOW, layout: 'side-by-side' },
    { width: 1142, layout: 'side-by-side' },
    // A hidden box has no width, so the layout stays as it was
    { width: 0, layout: 'side-by-side' },
  ])('sets the panes $layout in $width px', ({ width, layout }) => {
    const { box, panes, resize } = renderPanes();

    resize(width);

    expect(box).toHaveAttribute('data-layout', layout);
    expect(panes()?.classList.contains('flex-col!')).toBe(layout === 'stacked');
  });

  it('keeps what the panes hold when the layout changes', () => {
    const { box, resize } = renderPanes();
    const detail = screen.getByRole('textbox', { name: 'Detail' });

    resize(STACK_BELOW - 1);
    resize(1142);

    expect(box).toHaveAttribute('data-layout', 'side-by-side');
    expect(screen.getByRole('textbox', { name: 'Detail' })).toBe(detail);
    expect(screen.getByText('List')).toBeInTheDocument();
  });
});
