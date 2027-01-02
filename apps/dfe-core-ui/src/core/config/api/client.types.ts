import type { paths } from '@repo/dfe-engine-types';

export type DfeClientHttpMethod = 'get' | 'post' | 'put' | 'delete' | 'patch';

/** Extract the operation type for a path and method (when the endpoint exists). */
export type DfeClientOperationFor<
  Path extends keyof paths,
  Method extends DfeClientHttpMethod,
> = paths[Path] extends Record<Method, infer Op> ? Op : never;

/** Success response body: 200 or 201 application/json. */
export type DfeClientSuccessResponseBody<Op> = Op extends {
  responses: {
    200: { content: { 'application/json': infer R } };
  };
}
  ? R
  : Op extends {
        responses: {
          201: { content: { 'application/json': infer R } };
        };
      }
    ? R
    : Op extends {
          responses: {
            202: { content: { 'application/json': infer R } };
          };
        }
      ? R
      : never;

/** What says a write went to a review branch rather than to main. */
export interface ReviewFields {
  review_required?: boolean;
  pr_url?: string | null;
  review_branch?: string | null;
}

/** A write's answer with its review fields, which are all there is for a 204. */
export type DfeClientReviewableBody<Body> = [Body] extends [never]
  ? ReviewFields | undefined
  : Body & ReviewFields;

/** The item type of a list response: `{items: T[], next_page_token}`. */
export type DfeClientPageItem<R> = R extends { items: (infer T)[] } ? T : never;

type DfeClientBodyContent<R> = [R] extends [never]
  ? undefined
  : R extends { content: { 'application/json': infer B } }
    ? B
    : R extends { content: { 'multipart/form-data': infer B } }
      ? B | FormData
      : undefined;

/** Request body when present, optional or not (JSON or multipart). Prefer FormData for multipart endpoints. */
export type DfeClientRequestBody<Op> = Op extends { requestBody?: infer R }
  ? DfeClientBodyContent<NonNullable<R>>
  : undefined;

/** Path parameters when present. */
type DfeClientPathParams<Op> = Op extends { parameters: { path: infer P } }
  ? P
  : undefined;

/** Query parameters when present. */
type DfeClientQueryParams<Op> = Op extends { parameters: { query?: infer Q } }
  ? Q extends Record<string, unknown>
    ? Q
    : undefined
  : undefined;

/**
 * Header parameters when the operation declares them.
 *
 * Only headers the spec puts on that one operation are expressible, so this is
 * not a general escape hatch for setting arbitrary headers, such as
 * `If-Match` on the writes the engine guards. A header typed `string | null`
 * is omitted entirely when null, which is what an unguarded first write needs.
 */
type DfeClientHeaderParams<Op> = Op extends { parameters: { header?: infer H } }
  ? H extends Record<string, unknown>
    ? H
    : undefined
  : undefined;

/** Options for a request that has path params. */
export type DfeClientRequestOptions<
  Path extends keyof paths,
  Method extends DfeClientHttpMethod,
> =
  DfeClientOperationFor<Path, Method> extends infer Op
    ? Op extends never
      ? {
          pathParams?: undefined;
          queryParams?: undefined;
          body?: undefined;
          deadlineMs?: number;
        }
      : {
          pathParams?: DfeClientPathParams<Op>;
          queryParams?: DfeClientQueryParams<Op>;
          headerParams?: DfeClientHeaderParams<Op>;
          body?: DfeClientRequestBody<Op>;
          signal?: AbortSignal;
          /** Overrides the default deadline, for a call the engine is known to answer slowly. */
          deadlineMs?: number;
        }
    : never;

/** The type of one query parameter of a GET, without the `null` the spec allows: a filter control takes its options from here. */
export type DfeClientQueryParam<Path extends keyof paths, Key extends string> =
  DfeClientOperationFor<Path, 'get'> extends {
    parameters: { query?: infer Q };
  }
    ? Key extends keyof Q
      ? NonNullable<Q[Key]>
      : never
    : never;
