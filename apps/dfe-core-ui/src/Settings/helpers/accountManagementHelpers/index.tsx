import { Tooltip } from '@/core/components/Tooltip';
import { ORG_ROLE_OPTIONS, orgRoleOf } from '@/core/helpers/orgRoles';
import { AccountOrg } from '@/Settings/components/AccountManagement/AccountOrg';
import { RowActions } from '@/Settings/components/AccountManagement/RowActions';
import { SignInProviders } from '@/Settings/components/AccountManagement/SignInProviders';
import { TAccountsItemSummary } from '@/Settings/hooks/accounts/useFetchInfiniteFilteredAccounts/types';
import { Tag } from 'antd';

const EmptyText = () => (
  <span className="text-foreground/50 dark:text-dark-foreground/50">None</span>
);

const ORG_COLUMN = {
  title: 'Org',
  dataIndex: 'org',
  key: 'org',
  width: 130,
  render: (_: unknown, record: TAccountsItemSummary) => (
    <AccountOrg
      admin={record.admin}
      displayName={record.org_display_name}
      groups={record.groups}
      org={record.org}
    />
  ),
};

const GROUPS_COLUMN = {
  title: 'Groups',
  dataIndex: 'groups',
  key: 'groups',
  width: 120,
  render: (groups: string[]) => {
    if (!groups?.length) return null;
    // One group fits by name. More show as a count with the names on hover.
    if (groups.length === 1) {
      return (
        <Tag className="max-w-full truncate align-middle" title={groups[0]}>
          {groups[0]}
        </Tag>
      );
    }
    return (
      <Tooltip destroyOnHidden title={groups.join(', ')}>
        <Tag>{groups.length} Groups</Tag>
      </Tooltip>
    );
  },
};

const ROLE_COLUMN = {
  title: 'Role',
  key: 'role',
  width: 120,
  render: (_: unknown, record: TAccountsItemSummary) => {
    const role = orgRoleOf(record.org, record.groups ?? []);
    return (
      <Tag>{ORG_ROLE_OPTIONS.find(({ value }) => value === role)?.label}</Tag>
    );
  },
};

/** The account table's columns. A table of one organisation's accounts drops *orgColumn*, and one of another organisation's shows each account's *roleColumn* in place of its groups. */
export const renderColumns = ({
  isRetiredAdmin,
  orgColumn = true,
  renderActions = true,
  roleColumn = false,
}: {
  isRetiredAdmin: (record: TAccountsItemSummary) => boolean;
  orgColumn?: boolean;
  renderActions?: boolean;
  roleColumn?: boolean;
}) => [
  ...(orgColumn ? [ORG_COLUMN] : []),
  {
    title: 'User',
    key: 'user',
    // Each line truncates in the cell, with the full value on hover.
    render: (_: unknown, record: TAccountsItemSummary) => (
      <span className="flex flex-col min-w-0">
        {record.name?.trim() ? (
          <span className="truncate" title={record.name.trim()}>
            {record.name.trim()}
          </span>
        ) : (
          <EmptyText />
        )}
        {record.email?.trim() && (
          <span
            className="truncate text-xs text-foreground/50 dark:text-dark-foreground/50"
            title={record.email.trim()}
          >
            {record.email.trim()}
          </span>
        )}
      </span>
    ),
  },
  {
    title: 'Username',
    dataIndex: 'username',
    key: 'username',
    width: 280,
    render: (username: string, record: TAccountsItemSummary) => (
      <span className="flex items-center gap-2 min-w-0">
        <span className="min-w-0 truncate" title={username}>
          {username}
        </span>
        <span className="shrink-0">
          <SignInProviders account={record} />
        </span>
      </span>
    ),
  },
  roleColumn ? ROLE_COLUMN : GROUPS_COLUMN,
  {
    title: 'Status',
    dataIndex: 'enabled',
    key: 'enabled',
    width: 110,
    render: (enabled: boolean, record: TAccountsItemSummary) =>
      isRetiredAdmin(record) ? (
        <Tooltip
          destroyOnHidden
          title="Retired: the deployment stopped recreating this account, so its installed password no longer works. Break-glass is the way back in."
        >
          <Tag color="default">Retired</Tag>
        </Tooltip>
      ) : enabled && record.org_enabled === false ? (
        <Tooltip
          destroyOnHidden
          title="Its organisation is disabled, so it cannot sign in. Enabling the organisation restores it."
        >
          <Tag color="orange">Org disabled</Tag>
        </Tooltip>
      ) : (
        <Tag color={enabled ? 'green' : 'red'}>
          {enabled ? 'Active' : 'Inactive'}
        </Tag>
      ),
  },
  ...(renderActions
    ? [
        {
          title: 'Actions',
          key: 'actions',
          width: 85,
          align: 'center' as const,
          render: (_: unknown, record: TAccountsItemSummary) => (
            <RowActions
              username={record.username}
              isActive={record.enabled}
              isExternal={record.external}
              isBlocked={record.blocked}
            />
          ),
        },
      ]
    : []),
];
