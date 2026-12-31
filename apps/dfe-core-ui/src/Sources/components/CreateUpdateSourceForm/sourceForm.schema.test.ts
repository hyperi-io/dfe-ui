import { describe, expect, test } from 'vitest';
import { CreateUpdateSourceFormData, formSchema } from './sourceForm.schema';

const BASE = {
  source: 'crates-audit',
  enabled: true,
  archive: false,
} satisfies Pick<CreateUpdateSourceFormData, 'source' | 'enabled' | 'archive'>;

const messagesAt = (
  data: CreateUpdateSourceFormData,
  path: (string | number)[],
) => {
  const result = formSchema.safeParse(data);
  if (result.success) return [];
  return result.error.issues
    .filter(
      (issue) =>
        issue.path.length === path.length &&
        issue.path.every((part, index) => String(part) === String(path[index])),
    )
    .map((issue) => issue.message);
};

describe('formSchema source details', () => {
  test('a source carrying no archive decision is refused', () => {
    const { archive: _archive, ...withoutArchive } = BASE;
    const data = {
      ...withoutArchive,
      origin: 'receiver',
      match: { field: '_json.app', operator: 'equals', value: 'kv-proof' },
    } as CreateUpdateSourceFormData;

    expect(messagesAt(data, ['archive'])).toEqual(['Archive is required']);
  });
});

describe('formSchema meta schema', () => {
  const match = {
    field: '_json.app',
    operator: 'equals' as const,
    value: 'kv-proof',
  };
  const sharedTable = {
    ...BASE,
    origin: 'receiver',
    match,
    receiver_ui_config: { table: 'main' },
  } as const;
  const ownTable = {
    ...BASE,
    origin: 'receiver',
    match,
    receiver_ui_config: { table: 'own' },
  } as const;

  // The engine gives a source its own table only when a meta schema is pinned.
  test('an own-table source with no meta schema is refused on both fields', () => {
    const data: CreateUpdateSourceFormData = { ...ownTable };

    expect(messagesAt(data, ['schema', 'meta_schema'])).toEqual([
      'Meta schema is required',
    ]);
    expect(messagesAt(data, ['schema', 'meta_schema_version'])).toEqual([
      'Meta schema version is required',
    ]);
  });

  // The create form patches ttl_days and engine into `schema` before the user opens its tab.
  test('the patched defaults do not stand in for a meta schema on an own table', () => {
    const data: CreateUpdateSourceFormData = {
      ...ownTable,
      schema: { ttl_days: 30, engine: 'MergeTree' },
    };

    expect(messagesAt(data, ['schema', 'meta_schema'])).toEqual([
      'Meta schema is required',
    ]);
  });

  test('a shared-table source with only the patched defaults needs no meta schema', () => {
    const data: CreateUpdateSourceFormData = {
      ...sharedTable,
      schema: { ttl_days: 30, engine: 'MergeTree' },
    };

    expect(formSchema.safeParse(data).success).toBe(true);
  });

  // A clone or an edit seeds an absent meta schema as '', where a create leaves it unset.
  test('an empty meta schema is refused as an unset one is on an own topic', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,
      origin: 'fetcher',
      fetcher: { source_type: 'crates_io', topic: 'own', config: '' },
      schema: { meta_schema: '', meta_schema_version: '' },
    };

    expect(messagesAt(data, ['schema', 'meta_schema'])).toEqual([
      'Meta schema is required',
    ]);
    expect(messagesAt(data, ['schema', 'meta_schema_version'])).toEqual([
      'Meta schema version is required',
    ]);
  });

  test('an empty meta schema is accepted on the shared topic', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,
      origin: 'fetcher',
      fetcher: { source_type: 'crates_io', topic: 'main', config: '' },
      schema: { meta_schema: '', meta_schema_version: '' },
    };

    expect(formSchema.safeParse(data).success).toBe(true);
  });

  test('a shared-table meta schema with no version is refused on the version', () => {
    const data: CreateUpdateSourceFormData = {
      ...sharedTable,
      schema: { meta_schema: 'meta/syslog', ttl_days: 30 },
    };

    expect(messagesAt(data, ['schema', 'meta_schema_version'])).toEqual([
      'Meta schema version is required',
    ]);
    expect(messagesAt(data, ['schema', 'meta_schema'])).toEqual([]);
  });

  test('a shared-table version with no meta schema is refused on the meta schema', () => {
    const data: CreateUpdateSourceFormData = {
      ...sharedTable,
      schema: { meta_schema: '', meta_schema_version: '1.0.0' },
    };

    expect(messagesAt(data, ['schema', 'meta_schema'])).toEqual([
      'Meta schema is required',
    ]);
    expect(messagesAt(data, ['schema', 'meta_schema_version'])).toEqual([]);
  });
});

describe('formSchema origin', () => {
  test('a receiver source needs its match rule and ignores the fetcher block', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'receiver',
      match: { field: '_json.app', operator: 'equals', value: 'kv-proof' },
      fetcher: { source_type: '', topic: 'own', config: '' },
    };

    expect(formSchema.safeParse(data).success).toBe(true);
  });

  test('a receiver source with no match rule is refused field by field', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'receiver',
      match: { field: '', operator: undefined, value: '' },
    };

    expect(messagesAt(data, ['match', 'field'])).toContain('Field is required');
    expect(messagesAt(data, ['match', 'operator'])).toEqual([
      'Operator is required',
    ]);
  });

  test('alias fields left empty still let the match be checked', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,
      origin: 'receiver',
      match: { field: '_json.app', operator: 'equals', value: '' },
      aliases: { 'dfe-legacy-2x': undefined, 'elastic-agent': null },
    };

    expect(messagesAt(data, ['match', 'value'])).toEqual(['Value is required']);
  });

  test('the exists operator needs no value; every other operator does', () => {
    const exists: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'receiver',
      match: { field: '_json.app', operator: 'exists', value: '' },
    };
    expect(formSchema.safeParse(exists).success).toBe(true);

    const equals: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'receiver',
      match: { field: '_json.app', operator: 'equals', value: '' },
    };
    expect(messagesAt(equals, ['match', 'value'])).toEqual([
      'Value is required',
    ]);
  });

  test('a fetcher source needs a source type and ignores the match block', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'fetcher',
      fetcher: {
        source_type: 'crates_io',
        topic: 'main',
        config: 'crates:\n  - dfe-fetcher\n',
      },
    };

    expect(formSchema.safeParse(data).success).toBe(true);
  });

  test('a fetcher source with no source type is refused', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'fetcher',
      fetcher: { source_type: '', topic: 'own', config: '' },
    };

    expect(messagesAt(data, ['fetcher', 'source_type'])).toEqual([
      'Source type is required',
    ]);
  });

  test('config that is not YAML is a form error rather than a request', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'fetcher',
      fetcher: {
        source_type: 'crates_io',
        topic: 'own',
        config: 'crates: [unterminated',
      },
    };

    expect(messagesAt(data, ['fetcher', 'config'])).toHaveLength(1);
  });

  test('config that is not a mapping is refused', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'fetcher',
      fetcher: {
        source_type: 'crates_io',
        topic: 'own',
        config: '- one\n- two\n',
      },
    };

    expect(messagesAt(data, ['fetcher', 'config'])).toEqual([
      'Config must be a YAML mapping of keys',
    ]);
  });

  test('the two keys the engine sets are refused in the config', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'fetcher',
      fetcher: {
        source_type: 'crates_io',
        topic: 'own',
        config: 'enabled: true\ntopic: elsewhere\n',
      },
    };

    expect(messagesAt(data, ['fetcher', 'config'])).toEqual([
      'The engine sets enabled and topic; remove them from the config',
    ]);
  });

  test.each([
    {
      name: 'a whole fetcher file is refused, naming its top-level keys',
      source_type: 'aws',
      config:
        'accumulate:\n  max_rows: 10\nsources:\n  aws:\n    region: us-east-1\noutput:\n  type: kafka\ndlq:\n  enabled: true\n',
      messages: [
        'Config is the sources.aws block only; remove the fetcher-level keys sources, dlq, output, accumulate',
      ],
    },
    {
      name: 'one fetcher-level key is enough',
      source_type: 'crates_io',
      config: 'buffer:\n  max_bytes: 1\ncrates:\n  - scalo\n',
      messages: [
        'Config is the sources.crates_io block only; remove the fetcher-level key buffer',
      ],
    },
    {
      name: 'a fetcher file wins over the engine-owned keys nested in it',
      source_type: 'aws',
      config: 'sources:\n  aws:\n    enabled: true\n',
      messages: [
        'Config is the sources.aws block only; remove the fetcher-level key sources',
      ],
    },
    {
      name: 'the block itself is accepted',
      source_type: 'aws',
      config:
        'region: us-east-1\naccess_key_id: env:AWS_KEY\nservices:\n  - name: cloudtrail\n',
      messages: [],
    },
    {
      name: 'a rest block may name an instance after a fetcher-level word',
      source_type: 'rest',
      config:
        'output:\n  url: https://api.example.com\nmetrics:\n  url: https://m.example.com\n',
      messages: [],
    },
    {
      name: 'a rest block still refuses a pasted sources key',
      source_type: 'rest',
      config:
        'sources:\n  rest:\n    api:\n      url: https://api.example.com\n',
      messages: [
        'Config is the sources.rest block only; remove the fetcher-level key sources',
      ],
    },
  ])('$name', ({ source_type, config, messages }) => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,

      origin: 'fetcher',
      fetcher: { source_type, topic: 'own', config },
    };

    expect(messagesAt(data, ['fetcher', 'config'])).toEqual(messages);
  });
});

describe('formSchema grouped conditions', () => {
  const receiver = (
    match: CreateUpdateSourceFormData['match'],
  ): CreateUpdateSourceFormData => ({ ...BASE, origin: 'receiver', match });

  test('each blank in a nested condition is refused where the form shows it', () => {
    const data = receiver({
      join: 'all',
      parts: [
        { field: 'data_stream.dataset', operator: 'equals', value: '' },
        {
          join: 'any',
          parts: [{ field: '', operator: 'exists', value: '' }],
        },
      ],
    });

    expect(messagesAt(data, ['match', 'parts', 0, 'value'])).toEqual([
      'Value is required',
    ]);
    expect(
      messagesAt(data, ['match', 'parts', 1, 'parts', 0, 'field']),
    ).toEqual(['Field is required']);
    // exists compares nothing, so its empty value is not a blank.
    expect(
      messagesAt(data, ['match', 'parts', 1, 'parts', 0, 'value']),
    ).toEqual([]);
  });

  test('a group with no condition is refused', () => {
    expect(
      messagesAt(receiver({ join: 'any', parts: [] }), ['match', 'parts']),
    ).toEqual(['A group needs at least one condition']);
  });

  test('groups nested past the engine limit are refused', () => {
    let node: NonNullable<CreateUpdateSourceFormData['match']> = {
      field: 'a',
      operator: 'equals',
      value: 'b',
    };
    for (let level = 0; level < 5; level += 1) {
      node = { join: 'all', parts: [node] };
    }

    expect(messagesAt(receiver(node), ['match', 'parts'])).toEqual([
      'Groups nest at most 4 deep',
    ]);
  });

  test('a complete grouped match passes', () => {
    const data = receiver({
      join: 'all',
      parts: [
        {
          field: 'data_stream.dataset',
          operator: 'equals',
          value: 'cisco_ios.log',
        },
        {
          field: 'agent.type',
          operator: 'equals',
          value: 'winlogbeat',
          negate: true,
        },
      ],
    });

    expect(formSchema.safeParse(data).success).toBe(true);
  });
});

describe('formSchema expression', () => {
  test('an expression source needs its expression and leaves the conditions alone', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,
      origin: 'receiver',
      receiver_ui_config: { match_mode: 'expression' },
      match: { field: '', operator: 'equals', value: '' },
      when: '   ',
    };

    expect(messagesAt(data, ['when'])).toEqual(['Expression is required']);
    expect(messagesAt(data, ['match', 'field'])).toEqual([]);
  });
});

describe('formSchema external pipeline', () => {
  const external = {
    ...BASE,
    origin: 'external',
    schema: { meta_schema: 'meta/acme', meta_schema_version: '1.0.0' },
  } as CreateUpdateSourceFormData;

  test.each([
    ['a reference', 'vault:kv/acme/kafka', []],
    ['nothing', '', []],
    [
      'a literal secret',
      'hunter2',
      [
        'Name where the credential is kept, never the credential: start with vault:, bao:, openbao:, env:, file:',
      ],
    ],
  ])('a credential holding %s', (_name, credentialRef, expected) => {
    expect(
      messagesAt({ ...external, external: { credential_ref: credentialRef } }, [
        'external',
        'credential_ref',
      ]),
    ).toEqual(expected);
  });

  test('a tenant id with a comma is refused', () => {
    expect(
      messagesAt({ ...external, external: { allowed_org_ids: ['a,b'] } }, [
        'external',
        'allowed_org_ids',
      ]),
    ).toEqual(['a,b is not a tenant id: no commas or spaces']);
  });

  test('an external origin owns its table, so it needs a meta schema', () => {
    expect(
      messagesAt({ ...external, schema: {} }, ['schema', 'meta_schema']),
    ).toEqual(['Meta schema is required']);
  });

  test('the pipeline cannot be both the origin and the transform', () => {
    expect(
      messagesAt(
        {
          ...external,
          transform_ui_config: { assign: 'external' },
          transform: { engine: 'external' },
        },
        ['transform_ui_config', 'assign'],
      ),
    ).toEqual([
      'Your pipeline already writes the landing topic, so transform there or pick a DFE transform',
    ]);
  });
});

describe('view standards and mappings', () => {
  const view = (
    standard: string | undefined,
    value: string | { json_path: string },
  ): CreateUpdateSourceFormData => ({
    ...BASE,
    origin: 'receiver',
    match: { field: 'field', operator: 'equals', value: 'value' },
    views: [{ standard, custom_mappings: [{ key: 'event.code', value }] }],
  });

  test.each([
    ['a stored view naming no standard', view(undefined, 'event_code'), []],
    ['a target mapping', view('ecs', { json_path: 'EventID' }), []],
    ['a new view with none picked', view('', 'x'), ['Standard is required']],
    ['a blank mapping', view('ecs', ''), ['Value is required']],
  ])('%s', (_case, data, messages) => {
    expect([
      ...messagesAt(data, ['views', 0, 'standard']),
      ...messagesAt(data, ['views', 0, 'custom_mappings', 0, 'value']),
    ]).toEqual(messages);
  });
});

describe('custom mapping keys', () => {
  test.each([
    ['two mappings of one key', ['event.code', 'event.code'], 1],
    ['two keys', ['event.code', 'event.id'], 0],
  ])('%s', (_case, keys, refused) => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,
      origin: 'receiver',
      match: { field: 'field', operator: 'equals', value: 'value' },
      views: [
        {
          standard: 'ecs',
          custom_mappings: keys.map((key) => ({ key, value: 'column' })),
        },
      ],
    };

    expect(
      messagesAt(data, ['views', 0, 'custom_mappings', 1, 'key']),
    ).toHaveLength(refused);
  });
});

describe('formSchema transform environment', () => {
  test('a key set twice is refused on the second row', () => {
    const data: CreateUpdateSourceFormData = {
      ...BASE,
      origin: 'receiver',
      transform: {
        engine: 'vector',
        env: [
          { key: 'REGION', value: 'a' },
          { key: 'REGION', value: 'b' },
        ],
      },
    };
    expect(messagesAt(data, ['transform', 'env', 1, 'key'])).toEqual([
      'Key is already set',
    ]);
  });
});
