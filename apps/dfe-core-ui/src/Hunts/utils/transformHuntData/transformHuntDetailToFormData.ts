import type { CreateUpdateHuntFormData } from '@/Hunts/components/CreateUpdateHuntForm';
import type { THuntCreateRequest } from '@/Hunts/hooks/useCreateHunt/types';
import type { THuntDetailResponse } from '@/Hunts/hooks/useFetchHuntDetail/types';
import type { THuntUpdateRequest } from '@/Hunts/hooks/useUpdateHunt/types';
import { effectiveEnabled } from '@/Hunts/utils/autoDisable';

const cronList = (cron: THuntDetailResponse['cron']): string[] => {
  if (Array.isArray(cron)) {
    return cron;
  }
  return cron ? [cron] : [];
};

/** The engine takes one expression as a string and several as a list. */
const cronForRequest = (cron: string[]): string | string[] =>
  cron.length === 1 ? cron[0]! : cron;

export const transformHuntDetailToFormData = (
  hunt: THuntDetailResponse,
): CreateUpdateHuntFormData => ({
  display_name: hunt.display_name,
  name: hunt.name,
  customers: hunt.customers ?? [],
  cron: cronList(hunt.cron),
  log_buffer: hunt.log_buffer ?? 60,
  rules: hunt?.rules?.map((rule) => rule.rule_name) ?? [],
  global_target_table_name: hunt.global_target_table_name ?? '',
  global_source_table_name: hunt.global_source_table_name ?? '',
  enabled: effectiveEnabled(hunt),
});

/**
 * A blank target table is no key at all: the engine writes to the default
 * detection table when it is absent, and refuses an empty string.
 */
const targetTableField = (values: CreateUpdateHuntFormData) =>
  values.global_target_table_name?.trim()
    ? { global_target_table_name: values.global_target_table_name }
    : {};

export const transformHuntFormDataToCreateRequest = (
  values: CreateUpdateHuntFormData,
): THuntCreateRequest => {
  const { global_target_table_name: _target, cron, ...rest } = values;
  return { ...rest, cron: cronForRequest(cron), ...targetTableField(values) };
};

/**
 * An edit that leaves the switch alone must not name `enabled`, because the
 * engine clears an auto-disable on any PUT that names it true. The switch
 * opens showing the effective state, so turning it on is what clears it.
 */
const enabledField = (
  values: CreateUpdateHuntFormData,
  hunt: THuntDetailResponse,
) =>
  values.enabled !== effectiveEnabled(hunt) ? { enabled: values.enabled } : {};

export const transformHuntFormDataToUpdateRequest = (
  values: CreateUpdateHuntFormData,
  hunt: THuntDetailResponse,
): THuntUpdateRequest => ({
  display_name: values.display_name ?? null,
  cron: cronForRequest(values.cron),
  log_buffer: hunt.log_buffer ?? values.log_buffer,
  ...targetTableField(values),
  global_source_table_name: values.global_source_table_name,
  customers: values.customers,
  rules: values.rules,
  checkpoint_timestamp_field: hunt.checkpoint_timestamp_field ?? null,
  scheduling_mode: hunt.scheduling_mode ?? null,
  min_interval_seconds: hunt.min_interval_seconds ?? null,
  explain_queries: hunt.explain_queries ?? null,
  ...enabledField(values, hunt),
});
