import { TSourceVersionDetail } from '@/Sources/hooks/useFetchSourceDetail/types';
import { TSourceUpdateRequestBody } from '@/Sources/hooks/useUpdateSource/types';

/** The fields only an external pipeline takes, which the engine refuses on an app's transform. */
const withoutPipelineFields = <T extends object>(transform: T) =>
  Object.fromEntries(
    Object.entries(transform).filter(
      ([key]) =>
        ![
          'credential_ref',
          'org',
          'allowed_org_ids',
          'allowed_sources',
        ].includes(key),
    ),
  );

/** What was picked from one meta schema's columns, which means nothing on another. */
const withoutDerivedFields = <T extends object>(schema: T) =>
  Object.fromEntries(
    Object.entries(schema).filter(
      ([key]) =>
        ![
          'derived_schema',
          'derived_schema_version',
          'additional_fields',
        ].includes(key),
    ),
  );

/** The stored schema under the form's. No form schema means the shared table, which a pinned one would undo. */
const keepSchema = (
  sent: TSourceUpdateRequestBody['schema'],
  stored: TSourceVersionDetail['version']['schema'],
) => {
  if (!sent) return stored?.meta_schema ? undefined : stored;
  const moved = !!sent.meta_schema && sent.meta_schema !== stored?.meta_schema;
  return { ...(moved ? withoutDerivedFields(stored ?? {}) : stored), ...sent };
};

/**
 * A write replaces each block it is sent, so whatever the form has no control
 * for goes back as it was read.
 *
 * @param body - The request body built from the form
 * @param stored - The version the form was opened on
 * @returns The body with the stored fields under the form's own
 */
export const keepStoredFields = (
  body: TSourceUpdateRequestBody,
  stored: TSourceVersionDetail | undefined,
): TSourceUpdateRequestBody => {
  if (!stored) return body;
  const { header, schema, fetcher, external, transform } = stored.version;
  const sameEngine =
    !!body.transform && body.transform.engine === transform?.engine;
  return {
    ...body,
    // The form's switch is two-state, so a dormant source is named while the switch is untouched.
    ...(body.enabled === stored.enabled ? { state: stored.state } : {}),
    header: body.header ?? header,
    schema: keepSchema(body.schema, schema),
    ...(body.fetcher ? { fetcher: { ...fetcher, ...body.fetcher } } : {}),
    ...(body.external ? { external: { ...external, ...body.external } } : {}),
    ...(sameEngine
      ? {
          transform: {
            ...withoutPipelineFields(transform ?? {}),
            ...body.transform,
          },
        }
      : {}),
  } as TSourceUpdateRequestBody;
};
