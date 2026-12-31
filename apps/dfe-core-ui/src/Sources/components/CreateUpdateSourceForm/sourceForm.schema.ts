import type { components } from '@repo/dfe-engine-types';
import {
  CREDENTIAL_REFERENCE_PREFIXES,
  MATCH_OPERATORS,
} from '@repo/dfe-engine-types/limits';

import { SOURCE_TRANSPORTS } from '@/core/constants/source.constants';
import { TFieldTarget } from '@/core/utils/fieldTarget';
import { sourceNameValidator } from '@/core/validationSchemas/source.validation';
import { MAX_VIEWS } from '@/Sources/components/CreateUpdateSourceForm/ViewsTabContent/constants';
import { TCreateSourceRequestBody } from '@/Sources/hooks/useCreateSource/types';
import { TCompatBinding } from '@/Sources/hooks/useFetchCompat/types';
import {
  isMatchGroup,
  MATCH_NESTING_LIMIT,
  matchDepth,
  operatorTakesValue,
  TMatchFormNode,
} from '@/Sources/utils/sourceMatch';
import {
  ENGINE_OWNED_FETCHER_KEYS,
  fetcherFileKeysIn,
  parseFetcherConfig,
} from '@/Sources/utils/transformSourceData/helpers';

import z from 'zod';

type TSourceFetcher = NonNullable<TCreateSourceRequestBody['fetcher']>;
type TLogSource = components['schemas']['LogSource'];

/** The engine publishes both, so the form components read them from here. */
export { CREDENTIAL_REFERENCE_PREFIXES, MATCH_OPERATORS };

/** How a receiver source picks its records: conditions, or one CEL Fast expression. */
export const MATCH_MODES = ['conditions', 'expression'] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

/** Whether a source takes the deployment's compatibility profiles or names its own. */
export const COMPAT_MODES = ['inherit', 'own'] as const;
export type CompatMode = (typeof COMPAT_MODES)[number];

/** A source takes exactly one origin, and the engine refuses more or none. */
export const SOURCE_ORIGINS = ['receiver', 'fetcher', 'external'] as const;
export type SourceOrigin = (typeof SOURCE_ORIGINS)[number];

export const FETCHER_TOPICS = ['own', 'main'] as const;

export const FETCHER_TOPIC_LABELS: Record<TSourceFetcher['topic'], string> = {
  own: 'Own topic and table',
  main: 'Shared table',
};

export const RECEIVER_TABLES = ['own', 'main'] as const;

export const RECEIVER_TABLE_LABELS: Record<
  (typeof RECEIVER_TABLES)[number],
  string
> = {
  own: 'Own table',
  main: 'Shared table',
};

type IssueSink = Pick<z.RefinementCtx, 'addIssue'>;

/** The request body holds one value a key, so a repeat would drop one. */
const refuseRepeatedKeys =
  (message: string) => (entries: { key: string }[], ctx: IssueSink) => {
    const keys = new Set<string>();
    entries.forEach(({ key }, index) => {
      if (keys.has(key)) {
        ctx.addIssue({ code: 'custom', message, path: [index, 'key'] });
      }
      keys.add(key);
    });
  };

/** What the customer's own pipeline is held to, as the origin or as the transform. */
const externalPipelineSchema = {
  credential_ref: z.string().optional().nullable(),
  org: z.string().optional().nullable(),
  allowed_org_ids: z.array(z.string()).optional().nullable(),
  allowed_sources: z.array(z.string()).optional().nullable(),
};

/** Refuse what the engine refuses on the pipeline's own fields, at the path the form shows. */
const checkExternalPipeline = (
  pipeline:
    | {
        credential_ref?: string | null;
        allowed_org_ids?: string[] | null;
      }
    | null
    | undefined,
  path: (string | number)[],
  ctx: IssueSink,
) => {
  const reference = pipeline?.credential_ref?.trim();
  if (
    reference &&
    !CREDENTIAL_REFERENCE_PREFIXES.some((prefix) =>
      reference.startsWith(prefix),
    )
  ) {
    ctx.addIssue({
      code: 'custom',
      message: `Name where the credential is kept, never the credential: start with ${CREDENTIAL_REFERENCE_PREFIXES.join(', ')}`,
      path: [...path, 'credential_ref'],
    });
  }
  const badTenant = (pipeline?.allowed_org_ids ?? []).find((id) =>
    /[,\s]/.test(id),
  );
  if (badTenant !== undefined) {
    ctx.addIssue({
      code: 'custom',
      message: `${badTenant} is not a tenant id: no commas or spaces`,
      path: [...path, 'allowed_org_ids'],
    });
  }
};

const sourceDetailsTabSchema = {
  source: sourceNameValidator,
  display_name: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  enabled: z.boolean({ message: 'Enabled is required' }),
  // Null is a value here, not an omission: it puts the source back on the
  // deployment default, and the engine refuses one the deployment lacks.
  transport: z.enum(SOURCE_TRANSPORTS).optional().nullable(),
  // Required, so a form that lost the value is refused rather than sending none.
  archive: z.boolean({ message: 'Archive is required' }),
};

/**
 * Both origin blocks stay loose here: which one has to be filled in depends on
 * the selected origin, so the rules live in the cross-field refinement below.
 */
const originTabSchema = {
  origin: z.enum(SOURCE_ORIGINS, { message: 'Origin is required' }),

  // A tree of conditions and groups, checked by the origin refinement below,
  // which refuses a blank one only when this source is a receiver.
  match: z.custom<TMatchFormNode>().optional().nullable(),
  // CEL Fast, in place of match. The engine checks it at save.
  when: z.string().optional().nullable(),
  compat_profiles: z.custom<TCompatBinding[]>().optional().nullable(),
  // An alias field left empty holds undefined, and a type error here would skip the refinement below.
  aliases: z
    .record(z.string(), z.array(z.string()).optional().nullable())
    .optional()
    .nullable(),
  fetcher: z
    .object({
      // Same as match: a blank source_type is only refused for fetchers.
      source_type: z.string().optional().nullable(),
      topic: z.enum(FETCHER_TOPICS).optional().nullable(),
      // YAML text in the form; an object on the wire.
      config: z.string().optional().nullable(),
    })
    .optional()
    .nullable(),
  // The customer's own pipeline as the origin. Read only when the origin is external.
  external: z.object(externalPipelineSchema).optional().nullable(),
  receiver_ui_config: z
    .object({
      table: z.enum(RECEIVER_TABLES).optional().nullable(),
      match_mode: z.enum(MATCH_MODES).optional().nullable(),
      compat_mode: z.enum(COMPAT_MODES).optional().nullable(),
    })
    .optional()
    .nullable(),
};

/** Refuse the first blank in each condition, and an empty group, at the path the form shows it on. */
const checkMatchNode = (
  node: TMatchFormNode | null | undefined,
  path: (string | number)[],
  ctx: IssueSink,
) => {
  if (isMatchGroup(node)) {
    const parts = node?.parts ?? [];
    if (parts.length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'A group needs at least one condition',
        path: [...path, 'parts'],
      });
    }
    parts.forEach((part, index) =>
      checkMatchNode(part, [...path, 'parts', index], ctx),
    );
    return;
  }
  if (!node?.field?.trim()) {
    ctx.addIssue({
      code: 'custom',
      message: 'Field is required',
      path: [...path, 'field'],
    });
  }
  if (!node?.operator) {
    ctx.addIssue({
      code: 'custom',
      message: 'Operator is required',
      path: [...path, 'operator'],
    });
    return;
  }
  if (operatorTakesValue(node.operator) && !node.value?.trim()) {
    ctx.addIssue({
      code: 'custom',
      message: 'Value is required',
      path: [...path, 'value'],
    });
  }
};

/** A clone or an edit seeds an absent meta schema as '', so blank and unset mean the same. */
const isBlank = (value: string | null | undefined) => !value?.trim();

/**
 * The engine gives a source its own table only when a meta schema is pinned, so
 * a source the form puts on its own table (receiver Own table, fetcher own
 * topic) names both. A shared-table source names neither, or both.
 */
const checkMetaSchema = (
  data: {
    origin?: string;
    fetcher?: { topic?: string | null } | null;
    receiver_ui_config?: { table?: string | null } | null;
    schema?: {
      meta_schema?: string | null;
      meta_schema_version?: string | null;
    } | null;
  },
  ctx: IssueSink,
) => {
  // An external origin writes its own landing topic, so it always has its own table.
  const ownsTable =
    data.origin === 'external' ||
    (data.origin === 'fetcher'
      ? data.fetcher?.topic === 'own'
      : data.receiver_ui_config?.table === 'own');
  const hasSchema = !isBlank(data.schema?.meta_schema);
  const hasVersion = !isBlank(data.schema?.meta_schema_version);
  if ((ownsTable || hasVersion) && !hasSchema) {
    ctx.addIssue({
      code: 'custom',
      message: 'Meta schema is required',
      path: ['schema', 'meta_schema'],
    });
  }
  if ((ownsTable || hasSchema) && !hasVersion) {
    ctx.addIssue({
      code: 'custom',
      message: 'Meta schema version is required',
      path: ['schema', 'meta_schema_version'],
    });
  }
};

const schemaConfigTabSchema = {
  schema: z
    .object({
      // Required only for a source that owns its table, which the form-level
      // check below decides. The defaults patch ttl_days and engine into this
      // object on every create, so the object being present proves nothing.
      meta_schema: z.string().optional().nullable(),
      meta_schema_version: z.string().optional().nullable(),
      ttl_days: z.number().optional().nullable(),
      // Blank follows the DFE default.
      engine: z.string().optional().nullable(),
    })
    .optional(),
  header: z
    .object({
      type: z.string({ message: 'Header type is required' }),
      version: z.string({ message: 'Header version is required' }),
    })
    .optional(),
};

const transformTabSchema = {
  transform: z
    .object({
      engine: z
        .string({ message: 'Engine is required' })
        .min(1, { message: 'Engine is required' }),
      config_file: z.string().optional().nullable(),
      variant: z.string().optional().nullable(),
      env: z
        .array(
          z.object({
            key: z.string().min(1, { message: 'Key is required' }),
            value: z.string().min(1, { message: 'Value is required' }),
          }),
        )
        .superRefine(refuseRepeatedKeys('Key is already set'))
        .optional(),
      files: z.array(z.string()).optional(),
      ...externalPipelineSchema,
    })
    .optional()
    .nullable(),
  // Form-only: No Transform, which the request body sends as a clear, a DFE
  // transform, or the customer's own pipeline.
  transform_ui_config: z
    .object({
      assign: z
        .enum(['none', 'define_transform', 'external'])
        .optional()
        .nullable(),
    })
    .optional()
    .nullable(),
};
export type TransformTabSchemaValues = z.infer<typeof transformTabSchema>;

export const customMappingsFormSchema = z
  .array(
    z.object({
      key: z.string().min(1, { message: 'Key is required' }),
      // A column name, or the target object a mapping set through the API holds.
      value: z.custom<string | TFieldTarget>(
        (value) =>
          typeof value === 'string'
            ? value.length > 0
            : typeof value === 'object' && value !== null,
        { message: 'Value is required' },
      ),
    }),
  )
  .superRefine(refuseRepeatedKeys('Key is already mapped'))
  .optional();

const viewsTabSchema = {
  views: z
    .array(
      z.object({
        // Unset on a stored view follows the deployment's default standard.
        standard: z
          .string()
          .min(1, { message: 'Standard is required' })
          .nullish(),
        field_map: z.string().optional().nullable(),
        custom_mappings: customMappingsFormSchema,
        taxonomy: z.string().optional().nullable(),
        category: z.string().optional().nullable(),
        service: z.string().optional().nullable(),
        // No control on the form: held so a save returns what the engine sent.
        rule_standard: z.string().optional().nullable(),
        include_source_columns: z.boolean().optional(),
        log_sources: z.custom<TLogSource[]>().optional(),
      }),
    )
    .max(MAX_VIEWS, {
      message: `Maximum of ${MAX_VIEWS} views can be added (one per standard)`,
    })
    .optional()
    .nullable(),
};

export const formSchema = z
  .object({
    ...sourceDetailsTabSchema,
    ...originTabSchema,
    ...schemaConfigTabSchema,
    ...transformTabSchema,
    ...viewsTabSchema,
  })
  .superRefine((data, ctx) => {
    checkMetaSchema(data, ctx);

    if (data.transform_ui_config?.assign === 'external') {
      checkExternalPipeline(data.transform, ['transform'], ctx);
      if (data.origin === 'external') {
        ctx.addIssue({
          code: 'custom',
          message:
            'Your pipeline already writes the landing topic, so transform there or pick a DFE transform',
          path: ['transform_ui_config', 'assign'],
        });
      }
    }

    if (data.origin === 'external') {
      checkExternalPipeline(data.external, ['external'], ctx);
      return;
    }

    if (data.origin === 'fetcher') {
      if (!data.fetcher?.source_type?.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: 'Source type is required',
          path: ['fetcher', 'source_type'],
        });
      }

      const parsed = parseFetcherConfig(data.fetcher?.config);
      if (!parsed.ok) {
        ctx.addIssue({
          code: 'custom',
          message: parsed.message,
          path: ['fetcher', 'config'],
        });
        return;
      }

      const fileKeys = fetcherFileKeysIn(
        data.fetcher?.source_type,
        parsed.config,
      );
      if (fileKeys.length > 0) {
        ctx.addIssue({
          code: 'custom',
          message: `Config is the sources.${data.fetcher?.source_type?.trim() || '<type>'} block only; remove the fetcher-level ${fileKeys.length > 1 ? 'keys' : 'key'} ${fileKeys.join(', ')}`,
          path: ['fetcher', 'config'],
        });
        return;
      }

      const engineOwned = ENGINE_OWNED_FETCHER_KEYS.filter(
        (key) => key in parsed.config,
      );
      if (engineOwned.length > 0) {
        ctx.addIssue({
          code: 'custom',
          message: `The engine sets ${engineOwned.join(' and ')}; remove ${engineOwned.length > 1 ? 'them' : 'it'} from the config`,
          path: ['fetcher', 'config'],
        });
      }
      return;
    }

    if (data.receiver_ui_config?.match_mode === 'expression') {
      if (!data.when?.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: 'Expression is required',
          path: ['when'],
        });
      }
      return;
    }

    checkMatchNode(data.match, ['match'], ctx);
    if (matchDepth(data.match) > MATCH_NESTING_LIMIT) {
      ctx.addIssue({
        code: 'custom',
        message: `Groups nest at most ${MATCH_NESTING_LIMIT} deep`,
        path: ['match', 'parts'],
      });
    }
  });

export type CreateUpdateSourceFormData = z.input<typeof formSchema>;

const sourceDetailsTabFormKeys = Object.keys(sourceDetailsTabSchema);
const originTabFormKeys = Object.keys(originTabSchema);
const schemaConfigTabFormKeys = Object.keys(schemaConfigTabSchema);
const transformTabFormKeys = Object.keys(transformTabSchema);
const viewsTabFormKeys = Object.keys(viewsTabSchema);

export const TAB_FORM_VALIDATION_KEY_MAP = {
  sourceDetails: sourceDetailsTabFormKeys,
  origin: originTabFormKeys,
  schemaConfig: schemaConfigTabFormKeys,
  transform: transformTabFormKeys,
  views: viewsTabFormKeys,
};
