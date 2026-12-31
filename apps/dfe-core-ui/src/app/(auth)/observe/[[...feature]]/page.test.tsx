import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ObservePage from './page';

const shown = vi.hoisted(() => ({
  feature: 'search',
  colorMode: 'light',
  restored: true,
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ feature: [shown.feature] }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/core/contexts/ClientContext/ThemeContext', () => ({
  useTheme: () => ({
    colorMode: shown.colorMode,
    restored: shown.restored,
  }),
}));
vi.mock('@/core/contexts/HyperdxContext', () => ({
  useHyperdxUrl: () => 'https://hyperdx.test',
}));

const frame = () => screen.getByTitle<HTMLIFrameElement>('DFE Observe');
const addressTheme = () => new URL(frame().src).searchParams.get('theme');

describe('the framed HyperDX and the console theme', () => {
  beforeEach(() => {
    shown.feature = 'search';
    shown.colorMode = 'light';
    shown.restored = true;
  });

  it('posts a toggle to a loaded frame and leaves its address alone', () => {
    const { rerender } = render(<ObservePage />);
    fireEvent.load(frame());
    const address = frame().src;
    const target = frame().contentWindow;
    if (!target) throw new Error('the frame has no window');
    const post = vi.spyOn(target, 'postMessage');

    shown.colorMode = 'dark';
    rerender(<ObservePage />);

    expect(frame().src).toBe(address);
    expect(post).toHaveBeenCalledWith(
      { type: 'DFE_SET_THEME', theme: 'dark' },
      'https://hyperdx.test',
    );
  });

  it('follows the theme until the frame has loaded', () => {
    const { rerender } = render(<ObservePage />);

    shown.colorMode = 'dark';
    rerender(<ObservePage />);

    expect(addressTheme()).toBe('dark');
  });

  it('opens no frame until the saved theme has been read', () => {
    shown.restored = false;
    const { rerender } = render(<ObservePage />);
    expect(screen.queryByTitle('DFE Observe')).toBeNull();

    shown.restored = true;
    shown.colorMode = 'dark';
    rerender(<ObservePage />);

    expect(addressTheme()).toBe('dark');
  });

  it('opens another view in the theme now in force', () => {
    const { rerender } = render(<ObservePage />);
    fireEvent.load(frame());

    shown.colorMode = 'dark';
    shown.feature = 'chart';
    rerender(<ObservePage />);

    expect(addressTheme()).toBe('dark');
  });

  it('reopens a view it left before the next one loaded in the theme now in force', () => {
    const { rerender } = render(<ObservePage />);
    fireEvent.load(frame());

    shown.colorMode = 'dark';
    shown.feature = 'chart';
    rerender(<ObservePage />);
    shown.feature = 'search';
    rerender(<ObservePage />);

    expect(addressTheme()).toBe('dark');
  });
});
