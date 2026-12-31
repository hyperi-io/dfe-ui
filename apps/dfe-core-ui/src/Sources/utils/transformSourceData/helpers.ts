import yaml from 'yaml';

export type ObjectArrayFormEntries<V = string> =
  { key: string; value: V }[] | undefined;

export const objectArrayToObject = <V = string>(
  entries: ObjectArrayFormEntries<V>,
): Record<string, V> | undefined => {
  if (!entries?.length) {
    return undefined;
  }
  // fromEntries makes every key the record's own, `__proto__` included.
  return Object.fromEntries(entries.map(({ key, value }) => [key, value]));
};

export const objectToObjectArray = <V = string>(
  record: Record<string, V> | null | undefined,
): ObjectArrayFormEntries<V> => {
  if (!record || Object.keys(record).length === 0) {
    return undefined;
  }
  return Object.entries(record).map(([key, value]) => ({ key, value }));
};

export type FetcherConfig = Record<string, unknown>;

export type FetcherConfigParseResult =
  { ok: true; config: FetcherConfig } | { ok: false; message: string };

/** The engine sets these two on the deployed stanza, so a hand-set one is a 422. */
export const ENGINE_OWNED_FETCHER_KEYS = ['enabled', 'topic'] as const;

/**
 * The top-level keys of a whole dfe-fetcher config file. The engine nests the
 * Config field under `sources.<source_type>`, so any of these at its top is a
 * pasted file and lands one level too deep, where the fetcher ignores it.
 */
const FETCHER_FILE_KEYS = [
  'sources',
  'scheduler',
  'extractors',
  'ingest',
  'kafka',
  'buffer',
  'metrics',
  'dlq',
  'output',
  'cursor',
  'scaling',
  'accumulate',
  'oversize',
  'self_regulation',
  'instance_id',
  'org_id',
  'default_org_id',
  'config_reload_secs',
  'unwrap_nested_json',
  'version_check',
] as const;

/** These families key their block by an id the operator picks, so any word but `sources` can be an id. */
const ID_KEYED_FETCHER_TYPES = ['rest', 'db'];

/** The fetcher-level keys at the top of a Config, which belongs to one `sources.<type>` block. */
export const fetcherFileKeysIn = (
  sourceType: string | null | undefined,
  config: FetcherConfig,
): string[] =>
  (ID_KEYED_FETCHER_TYPES.includes(sourceType ?? '')
    ? ['sources']
    : FETCHER_FILE_KEYS
  ).filter((key) => key in config);

/** A real fetcher stanza is a few KB, and the editor is 300px tall. */
export const MAX_FETCHER_CONFIG_BYTES = 64 * 1024;

/** yaml's own default, pinned so an upgrade cannot raise it unnoticed. */
const MAX_YAML_ALIAS_COUNT = 100;

/**
 * The fetcher stanza is an object on the API and YAML text in the form.
 *
 * Empty text is an empty stanza, not an error: a fetcher family with no
 * options of its own is a valid source.
 */
export const parseFetcherConfig = (
  text?: string | null,
): FetcherConfigParseResult => {
  if (!text?.trim()) {
    return { ok: true, config: {} };
  }

  if (new TextEncoder().encode(text).byteLength > MAX_FETCHER_CONFIG_BYTES) {
    return {
      ok: false,
      message: `Config is larger than ${MAX_FETCHER_CONFIG_BYTES / 1024} KiB`,
    };
  }

  let parsed: unknown;
  try {
    parsed = yaml.parse(text, { maxAliasCount: MAX_YAML_ALIAS_COUNT });
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Config is not YAML',
    };
  }

  if (parsed == null) {
    return { ok: true, config: {} };
  }
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, message: 'Config must be a YAML mapping of keys' };
  }
  return { ok: true, config: parsed as FetcherConfig };
};

export const stringifyFetcherConfig = (
  config?: FetcherConfig | null,
): string =>
  config && Object.keys(config).length > 0
    ? yaml.stringify(config, { indent: 2, lineWidth: 0 })
    : '';
