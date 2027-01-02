'use client';

import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useFeatureFlagStore } from '@/core/stores/system/featureFlagStore';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { fetchFeatureFlagsApi } from './api';

export const useFetchFeatureFlags = () => {
  const flags = useFeatureFlagStore((state) => state.features);
  const setFeatures = useFeatureFlagStore((state) => state.setFeatures);
  const queryEnabled = flags == null;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.clientConfig.features(),
    queryFn: () => fetchFeatureFlagsApi(),
    enabled: queryEnabled,
  });

  useEffect(() => {
    if (!queryEnabled || !data) {
      return;
    }
    setFeatures(data);
  }, [data, queryEnabled, setFeatures]);

  return {
    // The store follows a render later, and neither side of a flag may mount before it is known.
    data: flags ?? data,
    isLoading: queryEnabled && isLoading,
    error: queryEnabled ? error : null,
    refetch,
  };
};
