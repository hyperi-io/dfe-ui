import { ApiError, getApiErrorResponseBody } from '@/core/config/api/client';
import { reservedSourceNameMessage } from '@/core/validationSchemas/source.validation';

/**
 * One reason the receiver refuses a source's rule, from the `rule_errors`
 * member of an `invalid_rule` problem. A `when` refusal carries the span, in
 * UTF-16 code units, where the check stopped.
 */
export type TRuleError = {
  field: string;
  message: string;
  span?: { start: number; end: number } | null;
};

const isString = (value: unknown): value is string => typeof value === 'string';

const bodyOf = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status
    ? getApiErrorResponseBody(error)
    : null;

/** A reorder naming other blocks than the field has now, with the list it has. */
export type TOrderConflict = { message: string; blocks: string[] };

export const getOrderConflict = (error: unknown): TOrderConflict | null => {
  const body = bodyOf(error, 409);
  if (body?.code !== 'order_conflict') return null;
  const blocks = body.blocks;
  return {
    message: body.detail ?? body.title,
    blocks: Array.isArray(blocks) ? blocks.filter(isString) : [],
  };
};

/** A guarded write refused because the revision it was read at has moved. */
export type TStaleRevision = { message: string; etag: string | null };

export const getStaleRevision = (error: unknown): TStaleRevision | null => {
  if (!(error instanceof ApiError) || error.status !== 412) return null;
  // A proxy can answer 412 with no body, and the revision still moved.
  const body = getApiErrorResponseBody(error);
  const etag = body?.etag;
  return {
    message: body?.detail ?? 'The revision this page read has changed',
    etag: isString(etag) ? etag : null,
  };
};

/** A guarded write sent with no revision at all. */
export const isMissingRevision = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 428;

/** Every reason the receiver would refuse a source's rule, each with its span. */
export const getRuleErrors = (error: unknown): TRuleError[] => {
  const body = bodyOf(error, 422);
  if (body?.code !== 'invalid_rule') return [];
  const ruleErrors = body.rule_errors;
  if (!Array.isArray(ruleErrors)) return [];
  return ruleErrors.filter(
    (entry): entry is TRuleError =>
      typeof entry === 'object' &&
      entry !== null &&
      isString((entry as TRuleError).field) &&
      isString((entry as TRuleError).message),
  );
};

/** An alias another enabled source already claims under the same profile. */
export type TAliasConflict = {
  message: string;
  profile: string;
  alias: string;
  conflictingSource: string;
};

export const getAliasConflict = (error: unknown): TAliasConflict | null => {
  const body = bodyOf(error, 409);
  if (body?.code !== 'alias_conflict') return null;
  const { profile, alias, conflicting_source } = body;
  if (!isString(profile) || !isString(alias)) return null;
  return {
    message: body.detail ?? body.title,
    profile,
    alias,
    conflictingSource: isString(conflicting_source) ? conflicting_source : '',
  };
};

/** The engine's refusal of the source's own name: a table the core schema owns, or a source the engine owns. */
export type TSourceNameConflict = { message: string };

/** The one sentence the engine writes for a reserved table, which has no code of its own. */
const RESERVED_TABLE_REFUSAL =
  /^source '([^']+)' would write to the '\1' table, which the core schema owns\./;

export const getSourceNameConflict = (
  error: unknown,
): TSourceNameConflict | null => {
  const body = bodyOf(error, 409);
  // The other 409s on a source write carry their own codes, and a bare conflict names no source.
  if (body?.code !== 'conflict' || !isString(body.source)) return null;
  const message = body.detail ?? body.title;
  // A reserved name reads the same here as in the form rule. Any other refusal, or this one reworded, keeps the engine's words.
  return {
    message: RESERVED_TABLE_REFUSAL.test(message)
      ? reservedSourceNameMessage(body.source)
      : message,
  };
};

/** A preview the engine cannot filter to this source's records until its own table exists. */
export const isMatchNotSampleable = (error: unknown): boolean =>
  bodyOf(error, 422)?.code === 'match_not_sampleable';
