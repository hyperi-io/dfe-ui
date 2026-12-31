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
import { DeleteVariableModal } from '.';

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withWrapper(({ children }) => <App>{children}</App>);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const PR = 'https://github.com/acme/deploy/pull/7';
const PATH = 'replicas';

describe('DeleteVariableModal', () => {
  it.each([
    {
      answer: { changed: true, review_required: true, pr_url: PR },
      says: 'replicas is waiting for review',
      done: 0,
    },
    {
      answer: { changed: true, review_required: false },
      says: 'deleted successfully',
      done: 1,
    },
    {
      answer: { changed: false, review_required: false },
      says: 'was not deleted',
      done: 1,
    },
    {
      path: 'resources/limits',
      answer: { changed: true, review_required: false },
      says: 'deleted successfully',
      done: 1,
    },
  ])('says "$says"', async ({ answer, says, done, path = PATH }) => {
    const user = userEvent.setup();
    let sent = '';
    server.use(
      http.delete('/api/v1/helm/files/:name/vars/:path', ({ params }) => {
        sent = `${params.name}/${params.path}`;
        return HttpResponse.json(answer);
      }),
    );
    const onSuccess = vi.fn();
    render(
      <DeleteVariableModal name="loader" path={path} onSuccess={onSuccess} />,
      { wrapper },
    );

    await user.click(
      await screen.findByRole('button', { name: `Delete loader/${path}` }),
    );
    await user.type(
      screen.getByPlaceholderText('Enter name/path to be deleted'),
      `loader/${path}`,
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText(says, { exact: false }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(onSuccess).toHaveBeenCalledTimes(done);
    expect(sent).toBe(`loader/${path}`);
  });

  it.each([
    { permissions: ['helmvars:write'], enabled: false },
    { permissions: ['helmvars:write', 'helmvars:override'], enabled: true },
  ])(
    'offers a locked variable to $permissions: $enabled',
    async ({ permissions, enabled }) => {
      server.use(
        http.get('/api/v1/auth/me', () => HttpResponse.json({ permissions })),
      );
      render(<DeleteVariableModal name="loader" path={PATH} locked />, {
        wrapper,
      });

      await waitFor(() => {
        const button = screen.getByRole('button', {
          name: 'Delete loader/replicas',
        });
        expect((button as HTMLButtonElement).disabled).toBe(!enabled);
      });
    },
  );
});
