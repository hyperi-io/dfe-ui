'use client';

import { createContext, useMemo } from 'react';
import { useFeatureFlags } from './hooks/useFeatureFlags';

export interface FeatureFlagProps {
  children: React.ReactNode;
  feature: string;
}

export const FeatureFlagContext = createContext<{
  isEnabled: boolean;
  /** The engine's flags aren't in yet, so neither branch may mount. */
  isLoading: boolean;
}>({
  isEnabled: false,
  isLoading: false,
});

export const FeatureFlag = ({ children, feature }: FeatureFlagProps) => {
  const { isFeatureEnabled, isLoading } = useFeatureFlags();
  const isEnabled = isFeatureEnabled(feature);

  const value = useMemo(
    () => ({
      isEnabled,
      isLoading,
    }),
    [isEnabled, isLoading],
  );

  return (
    <FeatureFlagContext.Provider value={value}>
      {children}
    </FeatureFlagContext.Provider>
  );
};
