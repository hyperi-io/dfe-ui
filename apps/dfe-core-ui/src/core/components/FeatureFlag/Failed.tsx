'use client';

import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { useContext } from 'react';

import { FeatureFlagContext } from './FeatureFlag';

/** What stands in for both branches when the flag can't be read. */
export const Failed = () => {
  const { isEnabled, error, retry } = useContext(FeatureFlagContext);

  return !isEnabled && error ? (
    <ReadErrorNotice
      title="Feature settings couldn't be read"
      error={error}
      onRetry={() => retry?.()}
    />
  ) : null;
};
