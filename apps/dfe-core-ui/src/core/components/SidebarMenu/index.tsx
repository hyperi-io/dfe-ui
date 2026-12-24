'use client';

import { IconWrapper } from '@/core/components/IconWrapper';
import {
  IconLayoutSidebarLeftCollapse as MenuFoldOutlined,
  IconLayoutSidebarRightCollapse as MenuUnfoldOutlined,
} from '@repo/dfe-icons';
import { Button, Layout } from 'antd';
import { useState } from 'react';

import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { SettingsActionButton } from '@/core/components/SettingsActionButton';
import { ThemeToggle } from '@/core/components/ThemeToggle';
import { useTheme } from '@/core/contexts/ClientContext/ThemeContext';
import { cn } from '@/core/utils/style';
import { Logo } from './Logo';
import { SidebarMenu } from './SidebarMenu';
import { SuiteVersion } from './SuiteVersion';

const { Sider } = Layout;

export const Sidebar = () => {
  const { colorMode } = useTheme();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <Sider
      className="h-screen border-r border-solid border-gray-200 dark:border-dark-background-secondary"
      theme={colorMode === 'light' ? 'light' : 'dark'}
      trigger={null}
      collapsible
      collapsed={collapsed}
      width={250}
      // Under 768px the open sidebar leaves the page too narrow to read
      breakpoint="md"
      onBreakpoint={setCollapsed}
    >
      {/* One column: the menu takes what the logo and footer leave and
          scrolls inside it, so the footer can never sit over a nav item. */}
      <div className="flex flex-col h-full">
        <div className="relative shrink-0">
          <Logo collapsed={collapsed} colorMode={colorMode} />
          <Button
            shape="circle"
            type="text"
            size="small"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            classNames={{
              root: cn(
                'focus:outline-2 focus:outline-tertiary focus:rounded-full',
                'absolute top-5 -right-3',
                'bg-background dark:bg-dark-background hover:bg-gray-200 dark:hover:bg-gray-800 border border-solid border-gray-300 dark:border-gray-700',
                'dark:text-dark-foreground! text-foreground!',
              ),
              icon: cn('text-xs h-full'),
            }}
            icon={
              collapsed ? (
                <IconWrapper icon={<MenuUnfoldOutlined />} />
              ) : (
                <IconWrapper icon={<MenuFoldOutlined />} />
              )
            }
            onClick={() => setCollapsed(!collapsed)}
          />
        </div>

        <CustomScrollbar innerPadding={false} className="flex-1 min-h-0">
          <SidebarMenu collapsed={collapsed} />
        </CustomScrollbar>

        <div
          className={cn(
            'shrink-0 flex gap-x-1 gap-y-2 flex-wrap px-7 content-end py-4 w-full items-center justify-end bg-background dark:bg-dark-background',
            collapsed && 'justify-center flex-col-reverse',
          )}
        >
          {!collapsed && <SuiteVersion className="mr-auto" />}
          <ThemeToggle
            className={cn('mr-2', collapsed && 'mr-0')}
            collapsed={collapsed}
          />
          <SettingsActionButton />
        </div>
      </div>
    </Sider>
  );
};
