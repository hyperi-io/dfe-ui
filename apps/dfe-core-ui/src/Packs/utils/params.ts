import type { PackDetail, PackParameter } from '@/Packs/utils/pack';

export interface PackValues {
  orgs?: string[];
  parameters?: Record<string, unknown>;
}

export interface PackSettings {
  orgs?: string[];
  parameters: Record<string, unknown>;
}

export const initialValues = (pack: PackDetail): PackValues => ({
  orgs: pack.orgs,
  parameters: Object.fromEntries(
    (pack.parameters ?? []).map(({ name, value }) => [
      name,
      value ?? undefined,
    ]),
  ),
});

/** A field left empty is null, which takes the pack's default. */
const orNull = (value: unknown) =>
  value === undefined ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && value.length === 0)
    ? null
    : value;

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export const installBody = (
  parameters: PackParameter[],
  values: PackValues,
): PackSettings => ({
  orgs: values.orgs ?? [],
  parameters: Object.fromEntries(
    parameters.map(({ name }) => [name, orNull(values.parameters?.[name])]),
  ),
});

/** Whether the pack's settings are no longer those of `opened`. */
export const hasMoved = (opened: PackDetail, now: PackDetail) =>
  opened.version !== now.version ||
  opened.installed_version !== now.installed_version ||
  !same(initialValues(opened), initialValues(now));

/** Only what differs from `opened`, since an update keeps what it isn't given. */
export const updateBody = (
  opened: PackDetail,
  values: PackValues,
): PackSettings => {
  const before = initialValues(opened);
  const orgs = values.orgs ?? [];
  const changed = (opened.parameters ?? []).flatMap(({ name }) => {
    const now = orNull(values.parameters?.[name]);
    return same(now, orNull(before.parameters?.[name])) ? [] : [[name, now]];
  });
  return {
    ...(same([...orgs].sort(), [...opened.orgs].sort()) ? {} : { orgs }),
    parameters: Object.fromEntries(changed),
  };
};
