import { server } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { http, HttpResponse } from 'msw';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ArtifactDetailDrawer } from '.';

// The tabs read the artefact's versions and usage, which deleting doesn't need.
vi.mock('@/Library/components/ArtifactVersions', () => ({
  ArtifactVersions: () => null,
}));

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const PR = 'https://github.com/acme/deploy/pull/7';
const WAITING = 'syslog-parse is waiting for review';

describe('ArtifactDetailDrawer delete', () => {
  it.each([
    { when: 'held for review', held: true },
    { when: 'applied', held: false },
  ])('closes the drawer when the delete is $when', async ({ held }) => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/library/syslog-parse', () =>
        HttpResponse.json({
          name: 'syslog-parse',
          kind: 'vrl',
          state: 'active',
        }),
      ),
      http.delete('/api/v1/library/syslog-parse', () =>
        HttpResponse.json({
          changed: true,
          review_required: held,
          pr_url: held ? PR : null,
        }),
      ),
    );
    const onClose = vi.fn();
    render(<ArtifactDetailDrawer artifact="syslog-parse" onClose={onClose} />, {
      wrapper,
    });

    await user.click(await screen.findByRole('button', { name: /Delete/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    if (held) {
      expect(await screen.findByText(WAITING)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Open the review request' }),
      ).toHaveAttribute('href', PR);
    } else {
      expect(screen.queryByText(WAITING)).toBeNull();
    }
  });

  it.each([
    { detail: 'still linked', says: 'still linked' },
    { detail: '', says: 'Delete refused' },
  ])(
    'shows a refusal with detail "$detail" on its own artefact only',
    async ({ detail, says }) => {
      const user = userEvent.setup();
      let answer: () => void = () => {};
      const answered = new Promise<void>((resolve) => {
        answer = resolve;
      });
      server.use(
        http.get('/api/v1/library/:name', ({ params }) =>
          HttpResponse.json({
            name: params.name,
            kind: 'vrl',
            state: 'active',
          }),
        ),
        http.delete('/api/v1/library/syslog-parse', async () => {
          await answered;
          return HttpResponse.json({ detail }, { status: 409 });
        }),
      );
      const onClose = vi.fn();
      const { rerender } = render(
        <ArtifactDetailDrawer artifact="syslog-parse" onClose={onClose} />,
        { wrapper },
      );

      await user.click(await screen.findByRole('button', { name: /Delete/ }));
      const close = screen.getByRole('button', { name: 'Close' });
      await waitFor(() => expect(close).toBeDisabled());
      answer();

      expect(
        await screen.findAllByText(says, { exact: false }),
      ).not.toHaveLength(0);
      await user.click(close);
      expect(onClose).toHaveBeenCalledOnce();
      rerender(<ArtifactDetailDrawer artifact="other" onClose={onClose} />);
      await waitFor(() =>
        expect(screen.queryByText('Delete refused')).toBeNull(),
      );
    },
  );
});
