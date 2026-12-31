import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { navigateWithReload } = vi.hoisted(() => ({
  navigateWithReload: vi.fn(),
}));

vi.mock('@/core/utils/navigation', () => ({ navigateWithReload }));

const { EngineUnavailableScene } = await import('.');

describe('EngineUnavailableScene', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('says the engine cannot be reached, without naming an address', () => {
    const { container } = render(<EngineUnavailableScene />);

    expect(
      screen.getByRole('heading', { name: 'Cannot reach the DFE engine' }),
    ).toBeInTheDocument();
    expect(container).toHaveTextContent(
      'The console could not connect to the engine. Check that it is running, then try again.',
    );
    expect(container.textContent).not.toMatch(/https?:|localhost|ECONN/);
  });

  test.each([
    ['ran out of time', true, 'The DFE engine has not answered yet', 2],
    ['was refused', false, 'Cannot reach the DFE engine', 0],
  ])(
    'retries by itself only where the wait %s',
    (_, timedOut, heading, reloads) => {
      vi.useFakeTimers();
      const first = render(<EngineUnavailableScene timedOut={timedOut} />);
      expect(
        screen.getByRole('heading', { name: heading }),
      ).toBeInTheDocument();

      vi.advanceTimersByTime(9_999);
      expect(navigateWithReload).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      // Each reload mounts the page afresh, which starts the next wait.
      first.unmount();
      render(<EngineUnavailableScene timedOut={timedOut} />);
      vi.advanceTimersByTime(10_000);

      expect(navigateWithReload).toHaveBeenCalledTimes(reloads);
      vi.useRealTimers();
    },
  );

  test('reloads the page it is shown on when the user retries', async () => {
    const user = userEvent.setup();
    render(<EngineUnavailableScene />);

    await user.click(screen.getByRole('button', { name: /try again/i }));

    expect(navigateWithReload).toHaveBeenCalledWith(window.location.href);
  });
});
