import {
  buildSidebarMenuGroups,
  sidebarMenuItems,
} from '@/core/components/SidebarMenu/SidebarMenu/constants';
import {
  UI_DISPLAY_ACTIONS,
  type UI_DISPLAY_ACTIONS_TYPE,
} from './rbac.constants';

// A user with none of these is shown the no-access page, so every sidebar destination's actions are in.
export const APP_ACCESS_ACTIONS: readonly UI_DISPLAY_ACTIONS_TYPE[] = [
  ...sidebarMenuItems(buildSidebarMenuGroups()).flatMap((item) => item.actions),
  // Observe (HyperDX embed) + direct query capability.
  UI_DISPLAY_ACTIONS.dashboard_read,
  UI_DISPLAY_ACTIONS.query_read,
  UI_DISPLAY_ACTIONS.query_execute,
  // Services.
  UI_DISPLAY_ACTIONS.service_read,
  // Settings.
  UI_DISPLAY_ACTIONS.org_read,
  UI_DISPLAY_ACTIONS.org_write,
  UI_DISPLAY_ACTIONS.org_delete,
  UI_DISPLAY_ACTIONS.account_read,
  UI_DISPLAY_ACTIONS.account_write,
  UI_DISPLAY_ACTIONS.account_delete,
  UI_DISPLAY_ACTIONS.role_read,
  UI_DISPLAY_ACTIONS.role_write,
  UI_DISPLAY_ACTIONS.role_delete,
  UI_DISPLAY_ACTIONS.group_read,
  UI_DISPLAY_ACTIONS.group_write,
  UI_DISPLAY_ACTIONS.group_delete,
  UI_DISPLAY_ACTIONS.oidc_read,
  UI_DISPLAY_ACTIONS.oidc_write,
  UI_DISPLAY_ACTIONS.oidc_delete,
  // Platform.
  UI_DISPLAY_ACTIONS.lifecycle_read,
];
