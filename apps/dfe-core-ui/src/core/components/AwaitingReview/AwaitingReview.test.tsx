import { Drawer } from '@/core/components/Drawer';
import { Form } from '@/core/components/Form';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { announceAwaitingReview, AwaitingReviewNote, awaitsReview } from '.';

describe('awaitsReview', () => {
  it.each([
    [{ review_required: true }, true],
    [{ review_required: false }, false],
    [{}, false],
    [undefined, false],
  ])('%j is %s', (response, expected) => {
    expect(awaitsReview(response)).toBe(expected);
  });
});

describe('AwaitingReviewNote', () => {
  const PR = 'https://github.com/acme/deploy/pull/7';

  it('links to the review request when there is one', () => {
    render(
      <AwaitingReviewNote
        detail="It applies once merged."
        review={{ pr_url: PR, review_branch: 'dfe/review/a' }}
      />,
    );

    const link = screen.getByRole('link', { name: 'Open the review request' });
    expect(link).toHaveAttribute('href', PR);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByText('It applies once merged.')).toBeInTheDocument();
  });

  it('names the branch when no review request was opened', () => {
    render(
      <AwaitingReviewNote
        detail="d"
        review={{ pr_url: null, review_branch: 'dfe/review/a' }}
      />,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/dfe\/review\/a/)).toBeInTheDocument();
  });

  it('does not link an address that is not http or https', () => {
    render(
      <AwaitingReviewNote
        detail="d"
        review={{ pr_url: 'javascript:alert(1)', review_branch: 'b' }}
      />,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/Review branch: b/)).toBeInTheDocument();
  });

  it('mutes its text so a card does not show it brighter than its title', () => {
    render(<AwaitingReviewNote detail="Held." review={{}} />);

    expect(screen.getByText('Held.').parentElement).toHaveClass(
      'text-sm',
      'text-foreground-muted',
      'dark:text-dark-foreground-muted',
    );
  });

  it('sends the reader to an administrator when the engine named neither', () => {
    render(<AwaitingReviewNote detail="Only this." review={{}} />);

    expect(screen.getByText('Only this.')).toBeInTheDocument();
    expect(
      screen.getByText('Ask your DFE administrator to review it.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Review branch/)).toBeNull();
  });
});

describe('announceAwaitingReview', () => {
  it('opens one notification that stays until it is closed', () => {
    const api = { info: vi.fn(), destroy: vi.fn() };

    announceAwaitingReview(api as never, 'Source awaiting review', {
      detail: 'd',
      review: { pr_url: null },
    });

    expect(api.info).toHaveBeenCalledOnce();
    expect(api.info).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Source awaiting review',
        placement: 'bottomRight',
        duration: 0,
      }),
    );
  });
});

// jsdom never ends an animation, so a closing notice would stay in the page.
const renderStill = (children: ReactNode) =>
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>
        <WriteThenOpen>{children}</WriteThenOpen>
      </App>
    </ConfigProvider>,
  );

const writeThenOpen = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Write' }));
  expect(await screen.findByText('A hunt waits')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Open' }));
};

const closeDrawer = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }),
  );

const TwoForms = () => {
  const [second, setSecond] = useState(true);

  return (
    <>
      <Form>
        <button type="button" onClick={() => setSecond(false)}>
          Drop the second
        </button>
      </Form>
      {second && (
        <Form>
          <button type="submit">Save second</button>
        </Form>
      )}
    </>
  );
};

const WriteThenOpen = ({ children }: { children: ReactNode }) => {
  const { notification } = App.useApp();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          notification.success({ title: 'Saved', duration: 0 });
          announceAwaitingReview(notification, 'A hunt waits', {
            detail: 'd',
            review: { pr_url: 'https://github.com/acme/deploy/pull/7' },
          });
        }}
      >
        Write
      </button>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Drawer title="Edit Hunt" open={open} onClose={() => setOpen(false)}>
        {children}
      </Drawer>
    </>
  );
};

describe('a held notice and a drawer', () => {
  it.each([
    {
      holds: 'a form',
      content: (
        <Form>
          <button type="submit">Save hunt</button>
        </Form>
      ),
      inside: 'Save hunt',
      notices: 0,
    },
    {
      holds: 'no form',
      content: <button type="button">Copy</button>,
      inside: 'Copy',
      notices: 1,
    },
  ])(
    'leaves $notices once a drawer with $holds opens, and the other toasts',
    async ({ content, inside, notices }) => {
      const user = userEvent.setup();
      renderStill(content);
      await writeThenOpen(user);
      await screen.findByRole('button', { name: inside });

      await waitFor(() =>
        expect(screen.queryAllByText('A hunt waits')).toHaveLength(notices),
      );
      expect(screen.getByText('Saved')).toBeInTheDocument();

      await closeDrawer(user);

      expect(await screen.findByText('A hunt waits')).toBeInTheDocument();
      expect(screen.getAllByText('A hunt waits')).toHaveLength(1);
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', 'https://github.com/acme/deploy/pull/7');
    },
  );

  it('names a change held over an open form, and shows its notice once the drawer closes', async () => {
    const user = userEvent.setup();
    const HeldInside = () => {
      const { notification } = App.useApp();
      return (
        <Form>
          <button
            type="button"
            onClick={() =>
              announceAwaitingReview(notification, 'A rule waits', {
                detail: 'd',
                review: {},
              })
            }
          >
            Add rule
          </button>
        </Form>
      );
    };
    renderStill(<HeldInside />);
    await writeThenOpen(user);

    await user.click(await screen.findByRole('button', { name: 'Add rule' }));

    expect(
      await screen.findByText('A rule waits', undefined, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Close this drawer to see the review request.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Ask your DFE administrator to review it.'),
    ).not.toBeInTheDocument();

    await closeDrawer(user);

    expect(
      await screen.findByText('Ask your DFE administrator to review it.'),
    ).toBeInTheDocument();
    expect(screen.getByText('A hunt waits')).toBeInTheDocument();
  });

  it('keeps a notice aside while any form in the drawer is open', async () => {
    const user = userEvent.setup();
    renderStill(<TwoForms />);
    await writeThenOpen(user);

    await user.click(
      await screen.findByRole('button', { name: 'Drop the second' }),
    );

    expect(screen.queryByText('A hunt waits')).not.toBeInTheDocument();

    await closeDrawer(user);

    expect(await screen.findByText('A hunt waits')).toBeInTheDocument();
  });
});
