'use client';

import { useFetchDefaults } from '@/core/hooks/useFetchDefaults';
import { useMemo } from 'react';

export const useFetchSystemDefaults = () => {
  const { data, isLoading, error, refetch } = useFetchDefaults();

  const defaults = useMemo(
    () =>
      data && {
        default_ttl_days: data.ttl_days.effective,
        default_engine: data.engine.effective,
        default_header_type: data.common_header_type.effective,
        default_header_version: data.common_header_version.effective,
      },
    [data],
  );

  return {
    data: defaults,
    isLoading,
    error: data ? null : error,
    refetch,
  };
};
