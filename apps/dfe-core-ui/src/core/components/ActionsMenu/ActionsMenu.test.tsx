import { Modal } from '@/core/components/Modal';
import { RbacProtected } from '@/core/components/RbacProtected';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, ConfigProvider } from 'antd';
import { useState } from 'react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActionsMenu } from '.';

const DialogAction = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Clone</Button>
      <Modal open={open} onCancel={() => setOpen(false)} title="Clone it">
        <input aria-label="Name" />
      </Modal>
    </>
  );
};

const trigger = () =>
  screen.getByRole('button', { name: /^(Close a|A)ctions$/ });

const server = setupServer(
  http.get('/api/v1/auth/me', () =>
    HttpResponse.json({ user_id: 'u', roles: [], permissions: [] }),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

describe('ActionsMenu', () => {
  it('stays open to show why a locked action is locked', async () => {
    const user = userEvent.setup();
    render(
      <ActionsMenu closeOnSelect>
        <RbacProtected action={RbacProtected.rbacActions.source_write}>
          <RbacProtected.Restricted tooltip={{ show: true }}>
            <Button disabled>Edit</Button>
          </RbacProtected.Restricted>
        </RbacProtected>
      </ActionsMenu>,
      { wrapper },
    );

    await user.click(trigger());
    await user.click(
      await screen.findByRole('button', {
        name: 'Insufficient role permissions',
      }),
    );

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Insufficient role permissions',
    );
  });

  it('closes when an action opens its dialog, and leaves the dialog open', async () => {
    const user = userEvent.setup();
    // Without motion the dialog finishes closing in jsdom, and only then moves focus back.
    render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <ActionsMenu closeOnSelect>
          <DialogAction />
        </ActionsMenu>
      </ConfigProvider>,
    );

    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Clone' }));

    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    const dialog = await screen.findByRole('dialog', { name: 'Clone it' });
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'copy');
    expect(dialog).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it('closes on Escape and returns focus to its trigger', async () => {
    const user = userEvent.setup();
    render(
      <ActionsMenu>
        <Button>Toggle</Button>
      </ActionsMenu>,
    );

    await user.click(trigger());
    await user.tab();
    await user.keyboard('{Escape}');

    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).toHaveFocus();
  });

  it('stays open on a press inside where it holds settings, not actions', async () => {
    const user = userEvent.setup();
    render(
      <ActionsMenu>
        <Button>Select all</Button>
      </ActionsMenu>,
    );

    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'Select all' }));

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
  });
});
