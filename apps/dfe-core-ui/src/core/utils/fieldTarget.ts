import { components } from '@repo/dfe-engine-types';

/** A mapping that names a column, a path inside `_json`, or both. */
export type TFieldTarget = components['schemas']['FieldTarget'];

/** What a mapping reads, in words. A view takes the column when its table has it, else the path. */
export const describeFieldTarget = (target: string | TFieldTarget): string => {
  if (typeof target === 'string') return target;
  const { column, json_path, type } = target;
  const reads = [column, json_path && `_json.${json_path}`]
    .filter(Boolean)
    .join(', else ');
  return type ? `${reads} (${type})` : reads;
};
