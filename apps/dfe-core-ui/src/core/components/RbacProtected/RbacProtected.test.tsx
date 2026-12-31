import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { RbacProtected } from '.';
import { ADMIN_MOCKED_RESPONSE, server } from './hooks/hooks.mocks';
import { UI_DISPLAY_ACTIONS } from './hooks/rbac.constants';

beforeAll(() =>
  server.listen({
    onUnhandledRequest: 'error',
  }),
);
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().reset();
});
afterAll(() => server.close());

const { wrapper } = buildTestWrapper().withReactQuery();

const TestRbacProtected = () => (
  <RbacProtected action={UI_DISPLAY_ACTIONS.schema_write}>
    <RbacProtected.Loader>
      <p>Loading...</p>
    </RbacProtected.Loader>
    <RbacProtected.Error>
      <p>Unexpected error</p>
    </RbacProtected.Error>
    <RbacProtected.Unrestricted>
      <p>Can view schemas upload</p>
    </RbacProtected.Unrestricted>
    <RbacProtected.Restricted>
      <p>Cannot view schemas upload</p>
    </RbacProtected.Restricted>
  </RbacProtected>
);

describe('RbacProtected', () => {
  describe('when the user has the required permission', () => {
    it('should render the children if the user has the required permission', async () => {
      render(<TestRbacProtected />, { wrapper });

      await waitFor(() => {
        expect(screen.getByText('Can view schemas upload')).toBeInTheDocument();
      });

      expect(
        screen.queryByText('Cannot view schemas upload'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Unexpected error')).not.toBeInTheDocument();
    });

    it('should render the loading fallback if the user groups are loading', async () => {
      render(<TestRbacProtected />, { wrapper });

      expect(
        screen.queryByText('Can view schemas upload'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Loading...')).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      });

      expect(screen.getByText('Can view schemas upload')).toBeInTheDocument();
    });
  });

  describe('when the user does not have the required permission', () => {
    beforeEach(() => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: {
            ...ADMIN_MOCKED_RESPONSE,
            permissions: [],
          },
        }),
      );
    });

    it('should not render the children if the user does not have the required permission', async () => {
      render(<TestRbacProtected />, { wrapper });

      await waitFor(() => {
        expect(
          screen.getByText('Cannot view schemas upload'),
        ).toBeInTheDocument();
      });

      expect(
        screen.queryByText('Can view schemas upload'),
      ).not.toBeInTheDocument();

      expect(screen.queryByText('Unexpected error')).not.toBeInTheDocument();
    });

    it('should not render the loading fallback if the user does not have the required permission', async () => {
      render(<TestRbacProtected />, { wrapper });

      expect(screen.queryByText('Loading...')).toBeInTheDocument();

      await waitFor(() => {
        expect(
          screen.getByText('Cannot view schemas upload'),
        ).toBeInTheDocument();
      });

      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    });
  });

  describe('when the user has an error', () => {
    beforeEach(() => {
      server.use(API_CONFIG_MOCKS.auth.me.get.error());
    });

    it('should render the error fallback if the user has an error', async () => {
      render(<TestRbacProtected />, { wrapper });

      await waitFor(() => {
        expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      });

      await waitFor(() => {
        expect(screen.queryByText('Unexpected error')).toBeInTheDocument();
      });

      expect(
        screen.queryByText('Can view schemas upload'),
      ).not.toBeInTheDocument();

      expect(
        screen.queryByText('Cannot view schemas upload'),
      ).not.toBeInTheDocument();
    });
  });

  it('keeps the children when a later read of the permissions fails', async () => {
    render(<TestRbacProtected />, { wrapper });
    await screen.findByText('Can view schemas upload');

    server.use(API_CONFIG_MOCKS.auth.me.get.error());
    await act(() => useAuthStore.getState().fetchMe({ force: true }));
    await screen.findByText('Unexpected error');

    expect(screen.getByText('Can view schemas upload')).toBeInTheDocument();
  });

  describe('a restricted control limited to readers', () => {
    const LimitedToReaders = () => (
      <RbacProtected action={UI_DISPLAY_ACTIONS.hunt_write}>
        <RbacProtected.Unrestricted>
          <p>Add Hunt</p>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted visibleTo={UI_DISPLAY_ACTIONS.hunt_read}>
          <p>Add Hunt disabled</p>
        </RbacProtected.Restricted>
        <p>page rendered</p>
      </RbacProtected>
    );

    it.each([
      ['a writer', ['hunt:write', 'hunt:read'], 'Add Hunt'],
      ['a reader who cannot write', ['hunt:read'], 'Add Hunt disabled'],
      ['a wildcard holder', ['hunt:*'], 'Add Hunt'],
      ['a user who cannot read', ['source:read'], null],
      ['a user with no permissions', [], null],
    ])('shows %s the right control', async (_who, permissions, shown) => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions },
        }),
      );
      render(<LimitedToReaders />, { wrapper });

      // Nothing renders while permissions load, so wait for them first.
      await waitFor(() => {
        expect(useAuthStore.getState().me).not.toBeNull();
      });
      await waitFor(() => {
        expect(
          screen.queryByText(shown ?? 'page rendered'),
        ).toBeInTheDocument();
      });
      for (const text of ['Add Hunt', 'Add Hunt disabled']) {
        if (text !== shown) {
          expect(screen.queryByText(text)).not.toBeInTheDocument();
        }
      }
    });
  });

  describe('the reason a control is restricted', () => {
    it('is a named button that shows the reason on keyboard focus', async () => {
      const user = userEvent.setup();
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: { ...ADMIN_MOCKED_RESPONSE, permissions: [] },
        }),
      );
      render(
        <RbacProtected action={UI_DISPLAY_ACTIONS.hunt_write}>
          <RbacProtected.Restricted tooltip={{ show: true }}>
            <button type="button" disabled>
              Add Hunt
            </button>
          </RbacProtected.Restricted>
        </RbacProtected>,
        { wrapper },
      );

      const reason = await screen.findByRole('button', {
        name: 'Insufficient role permissions',
      });
      await user.tab();

      expect(reason).toHaveFocus();
      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        'Insufficient role permissions',
      );
    });
  });
});
