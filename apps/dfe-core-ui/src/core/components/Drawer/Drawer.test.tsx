import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Form } from '@/core/components/Form';
import { WriteResultFeedback } from '@/core/components/WriteResultFeedback';
import userEvent from '@testing-library/user-event';
import { App, Switch } from 'antd';
import { describe, expect, it, vi } from 'vitest';
import { Drawer } from '.';

const WARNING = 'Closing now may discard unsaved data.';

const renderDrawer = (onClose: () => void) =>
  render(
    <App>
      <Drawer title="Edit Source" open onClose={onClose}>
        <input aria-label="Name" />
        <p>body</p>
      </Drawer>
    </App>,
  );

const clickMask = (container: HTMLElement) => {
  const mask = container.querySelector('.ant-drawer-mask');
  expect(mask).not.toBeNull();
  fireEvent.click(mask as Element);
};

const edit = () =>
  fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'x' } });

const pressEscape = () =>
  fireEvent.keyDown(document, { key: 'Escape', keyCode: 27 });

describe('Drawer', () => {
  // The close control lives in `extra`, so antd's own onClose has to be wired
  // or Escape reaches nothing.
  it('closes on Escape when clickaway protection is off', () => {
    const onClose = vi.fn();
    render(
      <App>
        <Drawer
          title="Edit Source"
          open
          onClose={onClose}
          preventClickaway={{ enabled: false }}
        >
          <p>body</p>
        </Drawer>
      </App>,
    );

    fireEvent.keyDown(document, { key: 'Escape', keyCode: 27 });

    expect(onClose).toHaveBeenCalled();
  });

  it('warns on Escape after an edit', async () => {
    const onClose = vi.fn();
    renderDrawer(onClose);

    edit();
    pressEscape();

    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText(WARNING)).toBeInTheDocument();
  });

  it.each([
    { how: 'mask', close: clickMask },
    { how: 'Escape', close: pressEscape },
  ])('closes on $how with nothing edited', ({ close }) => {
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    close(baseElement);

    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it.each([
    { submitOnEnter: true, submits: 1 },
    { submitOnEnter: false, submits: 0 },
  ])(
    'submits on Enter with nothing focused only when asked ($submitOnEnter)',
    async ({ submitOnEnter, submits }) => {
      const user = userEvent.setup();
      const onFinish = vi.fn();
      render(
        <App>
          <Drawer
            title="Edit Source"
            open
            onClose={vi.fn()}
            submitOnEnter={submitOnEnter}
          >
            <Form onFinish={onFinish}>
              <button type="submit">Save</button>
            </Form>
          </Drawer>
        </App>,
      );

      (document.activeElement as HTMLElement | null)?.blur();
      await user.keyboard('{Enter}');

      await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(submits));
    },
  );

  it('leaves Enter on its Close button to the button', async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    const onClose = vi.fn();
    render(
      <App>
        <Drawer title="Delete account" open onClose={onClose} submitOnEnter>
          <Form onFinish={onFinish}>
            <button type="submit">Delete</button>
          </Form>
        </Drawer>
      </App>,
    );

    screen.getByRole('button', { name: 'Close' }).focus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('counts a form edit made without typing', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { baseElement } = render(
      <App>
        <Drawer title="Edit Source" open onClose={onClose}>
          <Form>
            <Form.Item name="enabled" valuePropName="checked">
              <Switch aria-label="Enabled" />
            </Form.Item>
          </Form>
        </Drawer>
      </App>,
    );

    await user.click(screen.getByRole('switch', { name: 'Enabled' }));
    clickMask(baseElement);

    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText(WARNING)).toBeInTheDocument();
  });

  it('names its close button for assistive tech', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderDrawer(onClose);

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });

  it.each([true, false])(
    'keeps one close button with closable %s',
    (closable) => {
      render(
        <App>
          <Drawer open title="Title" closable={closable}>
            body
          </Drawer>
        </App>,
      );

      expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    },
  );

  it('closes on the X when clickaway protection is off', () => {
    const onClose = vi.fn();
    render(
      <App>
        <Drawer
          title="Edit Source"
          open
          onClose={onClose}
          preventClickaway={{ enabled: false }}
        >
          <p>body</p>
        </Drawer>
      </App>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('closes on the X when clickaway protection is on', () => {
    const onClose = vi.fn();
    renderDrawer(onClose);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
    expect(
      screen.queryByText('Closing now may discard unsaved data.'),
    ).not.toBeInTheDocument();
  });

  it('warns on the X after an edit', async () => {
    const onClose = vi.fn();
    renderDrawer(onClose);

    edit();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText(WARNING)).toBeInTheDocument();
  });

  it('closes on the X without a warning once what was typed is saved', () => {
    const onClose = vi.fn();
    const drawer = (saved: boolean) => (
      <App>
        <Drawer title="New artefact" open onClose={onClose}>
          <input aria-label="Name" />
          {saved && <WriteResultFeedback result={{ changed: true }} />}
        </Drawer>
      </App>
    );
    const view = render(drawer(false));
    edit();
    view.rerender(drawer(true));

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('warns about data loss when the mask is clicked after an edit', async () => {
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    edit();
    clickMask(baseElement);

    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText(WARNING)).toBeInTheDocument();
  });

  it('closes after confirming a mask click', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    edit();
    clickMask(baseElement);
    await user.click(await screen.findByRole('button', { name: 'Discard' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('stays open when the mask-click warning is cancelled', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    edit();
    clickMask(baseElement);
    await user.click(
      await screen.findByRole('button', { name: 'Keep editing' }),
    );

    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps editing on a click on the backdrop behind the warning', async () => {
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    edit();
    clickMask(baseElement);
    expect(await screen.findByText(WARNING)).toBeInTheDocument();

    const backdrop = document.querySelector('[data-clickaway-backdrop]');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop as Element);

    await waitFor(() => {
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps editing on Escape while the warning shows', async () => {
    const onClose = vi.fn();
    renderDrawer(onClose);

    edit();
    pressEscape();
    expect(await screen.findByText(WARNING)).toBeInTheDocument();

    pressEscape();

    await waitFor(() => {
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps editing on a click outside the warning', async () => {
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    edit();
    clickMask(baseElement);
    expect(await screen.findByText(WARNING)).toBeInTheDocument();

    clickMask(baseElement);

    await waitFor(() => {
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('requires the warning confirm action when close is explicit', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { baseElement } = render(
      <App>
        <Drawer
          title="Edit Source"
          open
          onClose={onClose}
          preventClickaway={{
            enabled: true,
            explicit: true,
            title: 'Pending deploys',
            message: 'There are pending deploys.',
            confirmLabel: 'Close',
            cancelLabel: 'Keep open',
          }}
        >
          <p>body</p>
        </Drawer>
      </App>,
    );

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).not.toHaveBeenCalled();
    const warning = await screen.findByText('There are pending deploys.');

    clickMask(baseElement);
    expect(onClose).not.toHaveBeenCalled();

    const closeButton = document.querySelector('[data-drawer-close]');
    expect(closeButton).not.toBeNull();
    await user.click(closeButton as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('There are pending deploys.')).toBeInTheDocument();

    const warningCard = warning.closest('.ant-card');
    expect(warningCard).not.toBeNull();
    await user.click(
      within(warningCard as HTMLElement).getByRole('button', { name: 'Close' }),
    );

    expect(onClose).toHaveBeenCalled();
  });

  it('dismisses only the warning when the drawer panel is clicked', async () => {
    const onClose = vi.fn();
    const { baseElement } = renderDrawer(onClose);

    edit();
    clickMask(baseElement);
    expect(await screen.findByText(WARNING)).toBeInTheDocument();

    fireEvent.click(screen.getByText('body'));

    await waitFor(() => {
      expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});
