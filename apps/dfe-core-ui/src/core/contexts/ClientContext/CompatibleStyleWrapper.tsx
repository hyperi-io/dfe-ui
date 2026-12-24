'use client';

import React from 'react';

import { App as AntdApp, ConfigProvider } from 'antd';

import { useTheme } from '@/core/contexts/ClientContext/ThemeContext';
import { colors } from '@/core/utils/theme';
import {
  darkAlgorithm,
  defaultAlgorithm,
} from '@/core/utils/theme/themeTokens';
import { typography } from '@/core/utils/theme/tokens/typography';
import { StyleProvider } from '@ant-design/cssinjs';

/* CompatibleStyleWrapper is a wrapper component that ensures the correct order of the layers
  This prevents tailwind 4 styles from being overridden by the antd styles
  *most of the time*
  https://ant.design/docs/react/compatible-style#layer
  https://tailwindcss.com/docs/preflight#overview
*/

const CompatibleStyleProviders = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { colorMode } = useTheme();
  return (
    <StyleProvider layer>
      <ConfigProvider
        theme={{
          algorithm: [colorMode === 'light' ? defaultAlgorithm : darkAlgorithm],
          token: {
            fontFamily: typography.fontFamily.base,
            fontFamilyCode: typography.fontFamily.mono,
            colorPrimary: colors.brand.tertiary,
            // Dark keeps Ant Design's red, which already reads at 5.64:1 there.
            ...(colorMode === 'light' && {
              colorError: colors.semantic.errorOnLight,
              // 7:1 on white, where Ant's description grey reads at 3.36:1.
              colorTextDescription: colors.neutral[600],
            }),
          },
          components: {
            Layout: {
              // The dark Sider ships navy (#001529); the panels are neutral 800, so match them.
              siderBg: colors.neutral[800],
            },
            Typography: {
              fontSizeHeading1: typography.fontSize['xl'],
              fontSizeHeading2: typography.fontSize['lg'],
              fontSizeHeading3: typography.fontSize['md'],
              fontSizeHeading4: typography.fontSize['base'],
              fontSizeHeading5: typography.fontSize['sm'],
            },
            Button: {
              // White on the tertiary blue reads at 2.71:1, navy at 6.94:1.
              primaryColor: colors.brand.primary,
            },
          },
        }}
      >
        <AntdApp>{children}</AntdApp>
      </ConfigProvider>
    </StyleProvider>
  );
};

export const CompatibleStyleWrapper = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return <CompatibleStyleProviders>{children}</CompatibleStyleProviders>;
};
