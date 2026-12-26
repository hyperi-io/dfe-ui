import { skipToken, useQuery } from '@tanstack/react-query';

/** A destination added to a hunt whose link to the hunt waits for review. */
export type THeldAlertLink = { name: string; pr_url?: string | null };

// Not in QUERY_KEYS, which lists endpoints: nothing fetches this one.
export const heldAlertLinksKey = (hunt: string) => [
  'hunt-alert-links-held',
  hunt,
];

/** The engine reports no waiting link, so these last as long as the page session. */
export const useHeldAlertLinks = (hunt: string) =>
  useQuery<THeldAlertLink[]>({
    queryKey: heldAlertLinksKey(hunt),
    queryFn: skipToken,
    gcTime: Infinity,
  }).data ?? [];
