import { apiClient } from '@/core/config/api';
import { ApiError, getApiErrorResponseBody } from '@/core/config/api/client';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import type { ChangeName, PackChange } from '@/Packs/utils/pack';
import type { PackSettings } from '@/Packs/utils/params';
import { invalidateRuleFeeds } from '@/Packs/utils/shared';
import {
  skipToken,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

/** What a write answered with, kept until a person closes it. */
export interface Outcome {
  at: number;
  pack: string;
  title: string;
  /** What the engine answered, or why no answer of its own came back. */
  response: PackChange | Error;
  closed?: boolean;
}

// Not in QUERY_KEYS, whose every entry is an engine endpoint.
const OUTCOMES = ['pack-outcomes'];

export const useOutcomes = () => {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery<Outcome[]>({
    queryKey: OUTCOMES,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const close = (at: number) =>
    queryClient.setQueryData<Outcome[]>(OUTCOMES, (all = []) =>
      all.map((one) => (one.at === at ? { ...one, closed: true } : one)),
    );
  return { outcomes: data, close };
};

const writeKey = (name: string) => ['pack-write', name];

export const usePackWriting = (name: string) =>
  useIsMutating({ mutationKey: writeKey(name) }) > 0;

export interface Change {
  change: ChangeName;
  body: PackSettings;
}

const changePack = (
  name: string,
  { change, body }: Change,
): Promise<PackChange> => {
  const options = { pathParams: { name } };
  if (change === 'remove') {
    return apiClient.post(API_CONFIG.packs.remove, options);
  }
  if (change === 'update') {
    return apiClient.post(API_CONFIG.packs.update, { ...options, body });
  }
  return apiClient.post(API_CONFIG.packs.install, {
    ...options,
    body: { ...body, orgs: body.orgs ?? [] },
  });
};

export const usePlanPack = (name: string) =>
  useMutation({
    mutationFn: ({ change, body }: Change) =>
      apiClient.post(API_CONFIG.packs.plan, {
        pathParams: { name },
        body: { ...body, change },
      }),
  });

export const useRemovalPlan = (
  name: string,
  /** What is installed, so a change to it is planned afresh. */
  installation: unknown[],
) =>
  useQuery({
    queryKey: ['pack-removal', name, ...installation],
    queryFn: ({ signal }) =>
      apiClient.post(API_CONFIG.packs.plan, {
        pathParams: { name },
        body: { change: 'remove', parameters: {} },
        signal,
      }),
    // Read afresh each time the person asks to remove the pack.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

/** Whether *error* leaves open if the engine made the change: no answer, or one that isn't its own. */
export const isUnanswered = (error: Error) => {
  if (!(error instanceof ApiError)) return true;
  const code = getApiErrorResponseBody(error)?.code;
  return !code || code === 'invalid_response';
};

const DONE = { install: 'Installed', update: 'Updated', remove: 'Removed' };

const outcomeTitle = (title: string, response: PackChange) => {
  if (response.review_required) return `${title} was sent for review`;
  if (!response.changed) return `Nothing to change in ${title}`;
  return `${DONE[response.change]} ${title}`;
};

export const useWritePack = (name: string, title: string) => {
  const queryClient = useQueryClient();
  const keep = (words: string, response: Outcome['response']) =>
    queryClient.setQueryData<Outcome[]>(OUTCOMES, (all = []) => [
      ...all,
      { at: Date.now(), pack: name, title: words, response },
    ]);

  return useMutation({
    mutationKey: writeKey(name),
    mutationFn: (change: Change) => changePack(name, change),
    onSuccess: (response) => {
      keep(outcomeTitle(title, response), response);
    },
    onError: (error) => {
      if (isUnanswered(error)) keep(`No answer about ${title}`, error);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.packs.list() });
      void invalidateRuleFeeds(queryClient);
    },
  });
};
