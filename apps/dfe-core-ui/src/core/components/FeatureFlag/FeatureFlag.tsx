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
  /** The engine's flags couldn't be read, so a flag not set locally is unknown. */
  error?: Error | null;
  retry?: () => void;
}>({
  isEnabled: false,
  isLoading: false,
});

export const FeatureFlag = ({ children, feature }: FeatureFlagProps) => {
  const { isFeatureEnabled, isLoading, error, refetch } = useFeatureFlags();
  const isEnabled = isFeatureEnabled(feature);

  const value = useMemo(
    () => ({
      isEnabled,
      isLoading,
      error,
      retry: () => void refetch?.(),
    }),
    [isEnabled, isLoading, error, refetch],
  );

  return (
    <FeatureFlagContext.Provider value={value}>
      {children}
    </FeatureFlagContext.Provider>
  );
};
