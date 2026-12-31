import { ADMIN_MOCKED_RESPONSE } from '@/core/components/RbacProtected/hooks/hooks.mocks';
import { API_CONFIG_MOCKS } from '@/core/config/api/endpoints/generator';
import { useAuthStore } from '@/core/stores/authStore';
import { buildTestWrapper } from '@/core/utils/test-utils/buildTestWrapper';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildSidebarMenuGroups, sidebarMenuItems } from './constants';
import { SidebarMenu } from './index';
import { server } from './SidebarMenu.mocks';

const meWithPermissions = (permissions: string[]) => ({
  ...ADMIN_MOCKED_RESPONSE,
  permissions,
});

const { wrapper } = buildTestWrapper()
  .withTheme()
  .withReactQuery()
  .withHyperdxPort('8090');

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

describe('SidebarMenu', () => {
  describe('collapsed is false', () => {
    it('should render menu list', async () => {
      render(<SidebarMenu collapsed={false} />, { wrapper });
      const menuItems = await screen.findAllByRole('link');

      const menuItemList = menuItems
        .map((item) => item.textContent)
        .filter((item) => !!item);

      expect(menuItemList).toEqual([
        // Observe
        'Search',
        'Saved Searches',
        'Chart Explorer',
        'Dashboards',
        // Data flow
        'Sources',
        'Meta Schemas',
        'Library',
        // Detect
        'Rules',
        'Rule feeds',
        'Packs',
        'Hunts',
        'Detections',
        'Field Maps',
        // Stack
        'Components',
        'Admin Tools',
      ]);
    });

    it('shows Admin Tools to a role holding deployment:*', async () => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: meWithPermissions(['deployment:*']),
        }),
      );

      render(<SidebarMenu collapsed={false} />, { wrapper });

      expect(
        await screen.findByRole('link', { name: 'Admin Tools' }),
      ).toHaveAttribute('href', '/admin-tools');
    });

    it('shows Field Maps to a role holding fieldmap:read', async () => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: meWithPermissions(['fieldmap:read']),
        }),
      );

      render(<SidebarMenu collapsed={false} />, { wrapper });

      expect(
        await screen.findByRole('link', { name: 'Field Maps' }),
      ).toHaveAttribute('href', '/field-maps');
    });

    it('hides Field Maps from a role without a fieldmap action', async () => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: meWithPermissions(['rule:read']),
        }),
      );

      render(<SidebarMenu collapsed={false} />, { wrapper });

      expect(
        await screen.findByRole('link', { name: 'Rules' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Field Maps' })).toBeNull();
    });

    // Detections asks for dashboard:read, unlike the rest of Detect, so either
    // family alone shows the Detect heading over a different set of links.
    it.each([
      {
        permission: 'dashboard:read',
        shown: 'Detections',
        hidden: 'Hunts',
      },
      { permission: 'hunt:read', shown: 'Hunts', hidden: 'Detections' },
    ])(
      'shows $shown under Detect, not $hidden, to a role holding only $permission',
      async ({ permission, shown, hidden }) => {
        server.use(
          API_CONFIG_MOCKS.auth.me.get.success({
            mockedResponse: meWithPermissions([permission]),
          }),
        );

        render(<SidebarMenu collapsed={false} />, { wrapper });

        expect(
          await screen.findByRole('link', { name: shown }),
        ).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: hidden })).toBeNull();
        expect(
          screen.getAllByRole('presentation').map((item) => item.textContent),
        ).toContain('Detect');
      },
    );

    it('never shows Admin Tools to a role that only reads deployments', async () => {
      server.use(
        API_CONFIG_MOCKS.auth.me.get.success({
          mockedResponse: meWithPermissions([
            'deployment:read',
            'service:read',
            'dashboard:read',
          ]),
        }),
      );

      render(<SidebarMenu collapsed={false} />, { wrapper });

      expect(
        await screen.findByRole('link', { name: 'Components' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: 'Admin Tools' }),
      ).not.toBeInTheDocument();
    });

    it('should group the destinations in the order a record travels', async () => {
      render(<SidebarMenu collapsed={false} />, { wrapper });
      await screen.findAllByRole('link');

      const headings = screen
        .getAllByRole('presentation')
        .map((item) => item.textContent);

      expect(headings).toEqual(['Observe', 'Data flow', 'Detect', 'Stack']);
    });

    it('should place every destination under exactly one group', async () => {
      const groups = buildSidebarMenuGroups('http://hyperdx.example:8090');
      const keys = sidebarMenuItems(groups).map((item) => item.key);

      expect(new Set(keys).size).toBe(keys.length);
    });

    it('should navigate to the correct page when a menu item is clicked', async () => {
      render(<SidebarMenu collapsed={false} />, { wrapper });
      const menuItems = await screen.findAllByRole('link');
      expect(menuItems[0]).toHaveAttribute('href', '/observe/search');
      expect(menuItems[1]).toHaveAttribute('href', '/observe/search/list');
    });

    it('should not show tooltip on hover', async () => {
      render(<SidebarMenu collapsed={false} />, { wrapper });
      const menuItems = await screen.findAllByRole('link');

      expect(menuItems[0]).toHaveAttribute('href', '/observe/search');
    });
  });

  describe('collapsed is true', async () => {
    it('should show tooltip on hover', async () => {
      const user = userEvent.setup();
      render(<SidebarMenu collapsed={true} />, { wrapper });
      const menuItems = await screen.findAllByRole('link');

      await user.hover(menuItems[0]);

      await waitFor(() => {
        const searchElements = screen.getAllByText('Search');
        expect(searchElements.length).toBeGreaterThan(0);
      });
    });

    it('should render icon list', async () => {
      const { container } = render(<SidebarMenu collapsed={true} />, {
        wrapper,
      });
      const sidebar = container.querySelector('ul');
      expect(sidebar).toBeTruthy();

      await waitFor(() => {
        const collapsedMenuItemList = within(sidebar as HTMLElement)
          .getAllByRole('link')
          .map((item) => item.textContent?.trim())
          .filter((item) => !!item);

        expect(collapsedMenuItemList).toEqual([]);
      });
    });

    it('should navigate to the correct page when a menu item is clicked', async () => {
      render(<SidebarMenu collapsed={true} />, { wrapper });
      const menuItemList = await screen.findAllByRole('link');

      expect(menuItemList[0]).toHaveAttribute('href', '/observe/search');
    });
  });
});
