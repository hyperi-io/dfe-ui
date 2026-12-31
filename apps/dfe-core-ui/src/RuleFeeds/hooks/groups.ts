import { awaitsReview } from '@/core/components/AwaitingReview';
import { RbacProtected } from '@/core/components/RbacProtected';
import { apiClient } from '@/core/config/api';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useAdministeredOrg } from '@/core/hooks/useAdministeredOrg';
import { useDecisions } from '@/RuleFeeds/hooks/decisions';
import { invalidateRuleFeeds } from '@/RuleFeeds/hooks/invalidate';
import { markSaved } from '@/RuleFeeds/hooks/saved';
import type { RuleGroup, RuleGroupWrite } from '@/RuleFeeds/utils/group';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const GROUP_PAGE = 20;
const COUNT_AGAIN_MS = 30_000;
/** The key of every group write, so its dialog can stay open until one ends. */
export const GROUP_WRITES = ['rule-group-write'];

/** The engine takes group writes and previews from a platform account alone. */
export const useCanWriteGroups = () => {
  const administered = useAdministeredOrg();
  const { isAuthorized } = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.rule_groups_write,
  });
  return isAuthorized && !administered;
};

export const useGroups = (page: number) =>
  useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.groups(), { page }],
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.groups, {
        queryParams: { page_size: GROUP_PAGE, skip: (page - 1) * GROUP_PAGE },
        signal,
      }),
    // Null while the engine works the rules out.
    refetchInterval: ({ state }) =>
      state.data?.items.some(({ counts }) => counts?.to_decide === null)
        ? COUNT_AGAIN_MS
        : false,
  });

/** One group with its ETag, which a caller bound to orgs is not given. */
export const useGroup = (name: string) =>
  useQuery({
    queryKey: QUERY_KEYS.ruleFeeds.group(name),
    queryFn: ({ signal }) =>
      apiClient.getWithEtag(API_CONFIG.ruleFeeds.group, {
        pathParams: { name },
        signal,
      }),
    // A write sends the ETag, so it must be what the person is looking at.
    refetchOnWindowFocus: false,
    gcTime: 0,
  });

/** Creates the group where `etag` is null, else replaces the one it was read from. */
export const useSaveGroup = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: GROUP_WRITES,
    mutationFn: ({
      name,
      group,
      etag,
    }: {
      name: string;
      group: RuleGroupWrite;
      etag: string | null;
    }) =>
      apiClient.writeReviewable(API_CONFIG.ruleFeeds.group, 'put', {
        pathParams: { name },
        headerParams: etag ? { 'If-Match': etag } : { 'If-None-Match': '*' },
        body: group,
      }),
    onSuccess: (response, { name }) => {
      markSaved(queryClient, { group: name, held: awaitsReview(response) });
      void invalidateRuleFeeds(queryClient);
    },
  });
};

export const useDeleteGroup = (name: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: GROUP_WRITES,
    mutationFn: (etag: string) =>
      apiClient.writeReviewable(API_CONFIG.ruleFeeds.group, 'delete', {
        pathParams: { name },
        headerParams: { 'If-Match': etag },
      }),
    onSuccess: (response) => {
      markSaved(queryClient, {
        group: name,
        deleted: true,
        held: awaitsReview(response),
      });
      void invalidateRuleFeeds(queryClient);
    },
  });
};

const preview = (body: RuleGroup, signal?: AbortSignal) =>
  apiClient.post(API_CONFIG.ruleFeeds.groupPreview, { body, signal });

export const usePreviewGroup = () =>
  useMutation({ mutationFn: (body: RuleGroup) => preview(body) });

/** What a stored group asks for. */
export const useGroupItems = (name: string, group: RuleGroup) =>
  useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.groupPreview(), name, group],
    queryFn: ({ signal }) => preview(group, signal),
  });

/** The feeds a group may name: all of them for who can list them, else those in use. */
export const useFeedOptions = (canReadFeeds: boolean) => {
  const feeds = useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.feeds(), { all: true }],
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.ruleFeeds.feeds, { signal }),
    enabled: canReadFeeds,
  });
  const groups = useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.groups(), { all: true }],
    queryFn: ({ signal }) =>
      apiClient.getAll(API_CONFIG.ruleFeeds.groups, { signal }),
    enabled: !canReadFeeds,
  });
  const decisions = useDecisions({ enabled: !canReadFeeds });

  const names = canReadFeeds
    ? (feeds.data ?? []).map(({ name }) => name)
    : [
        ...(groups.data ?? []).map(({ group }) => group.feed),
        ...(decisions.data ?? []).map(({ feed }) => feed),
      ];

  const reads = canReadFeeds ? [feeds] : [groups, decisions];

  return {
    names: [...new Set(names)].sort(),
    feeds: feeds.data ?? [],
    error: reads.find(({ error }) => error)?.error,
    retry: () => reads.forEach((read) => void read.refetch()),
  };
};
