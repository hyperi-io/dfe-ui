import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ClickawayModal } from './ClickawayModal';

describe('ClickawayModal', () => {
  it('takes clicks on the backdrop itself, not on the page behind it', async () => {
    const user = userEvent.setup();
    const onOutsideClick = vi.fn();
    const { container } = render(
      <ClickawayModal
        onOk={vi.fn()}
        onCancel={vi.fn()}
        onOutsideClick={onOutsideClick}
      />,
    );

    expect(container.firstChild).not.toHaveClass('pointer-events-none');
    await user.click(screen.getByText('Potential data loss warning'));
    expect(onOutsideClick).not.toHaveBeenCalled();
    await user.click(container.firstChild as HTMLElement);
    expect(onOutsideClick).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when Keep editing is clicked', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<ClickawayModal onOk={vi.fn()} onCancel={onCancel} />);

    await user.click(screen.getByRole('button', { name: 'Keep editing' }));

    expect(onCancel).toHaveBeenCalled();
  });

  it('calls onOk when Discard is clicked', async () => {
    const user = userEvent.setup();
    const onOk = vi.fn();
    render(<ClickawayModal onOk={onOk} onCancel={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(onOk).toHaveBeenCalled();
  });
});
