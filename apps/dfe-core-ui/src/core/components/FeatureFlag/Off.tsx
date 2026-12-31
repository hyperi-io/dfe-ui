'use client';

import { useContext } from 'react';

import { FeatureFlagContext } from './FeatureFlag';

interface OffProps {
  children: React.ReactNode;
}
export const Off = ({ children }: OffProps) => {
  const { isEnabled, isLoading } = useContext(FeatureFlagContext);

  return !isEnabled && !isLoading ? <>{children}</> : null;
};
