/**
 * The HyperDX route a dfe-ui `/observe/**` path opens, `search` when it
 * names none.
 *
 * Next hands the segments over decoded, so each is encoded again and empty,
 * `.` and `..` ones are dropped: a crafted link can't add a query, a
 * fragment or a parent step to the frame's URL.
 */
export function observeFeaturePath(
  segments: readonly string[] | undefined,
): string {
  const kept = (segments ?? [])
    .filter((segment) => segment !== '' && segment !== '.' && segment !== '..')
    .map(encodeURIComponent);
  return kept.length > 0 ? kept.join('/') : 'search';
}
