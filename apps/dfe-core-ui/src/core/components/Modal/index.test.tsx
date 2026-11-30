import { Form } from '@/core/components/Form';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from '.';

describe('Modal', () => {
  it('opens when the open prop becomes true', () => {
    const { rerender } = render(
      <Modal open={false} title="Delete source">
        Are you sure?
      </Modal>,
    );

    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument();

    rerender(
      <Modal open title="Delete source">
        Are you sure?
      </Modal>,
    );

    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
  });

  it('calls onCancel when the dialog is dismissed', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <Modal open title="Delete source" onCancel={onCancel}>
        Are you sure?
      </Modal>,
    );

    await user.click(screen.getByText('Close'));

    expect(onCancel).toHaveBeenCalled();
  });

  it.each([
    { focus: 'nothing', submitOnEnter: true, submits: 1 },
    { focus: 'the close button', submitOnEnter: true, submits: 1 },
    { focus: 'nothing', submitOnEnter: false, submits: 0 },
  ])(
    'with focus on $focus, submits on Enter only when asked ($submitOnEnter)',
    async ({ focus, submitOnEnter, submits }) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      const onCancel = vi.fn();
      render(
        <Modal
          open
          title="Clone role"
          footer={null}
          onCancel={onCancel}
          submitOnEnter={submitOnEnter}
        >
          <Form onFinish={onFinish}>
            <button type="submit">Clone</button>
          </Form>
        </Modal>,
      );

      const close = document.querySelector<HTMLElement>('.ant-modal-close');
      if (focus === 'the close button') close?.focus();
      else (document.activeElement as HTMLElement | null)?.blur();
      await user.keyboard('{Enter}');

      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(submits));
      if (submitOnEnter) expect(onCancel).not.toHaveBeenCalled();
    },
  );
});
