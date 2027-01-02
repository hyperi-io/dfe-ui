import {
  announceAwaitingReview,
  awaitsReview,
  huntsReviewTitle,
  REVIEW_DETAIL,
} from '@/core/components/AwaitingReview';
import { App } from 'antd';
import { REAUTH_HEADER } from '@/core/hooks/useReauth';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateOrganisation } from './api';
import { reportNotApplied } from './reportNotApplied';
import {
  TOrganisationUpdateRequestBody,
  TOrganisationUpdateResponse,
} from './types';

interface UseUpdateOrganisationProps {
  onSuccess?: (data: TOrganisationUpdateResponse) => void;
  /** The re-auth grant an update carries when it changes the IDs or whether the organisation is enabled. */
  reauth?: () => string | undefined;
  onError?: (error: Error) => void;
  org_name: string;
}

export const useUpdateOrganisation = ({
  org_name,
  onSuccess,
  onError,
  reauth,
}: UseUpdateOrganisationProps) => {
  const queryClient = useQueryClient();
  const { notification } = App.useApp();
  const { data, mutate, isPending, error, reset } = useMutation({
    mutationFn: (organisation: TOrganisationUpdateRequestBody) =>
      updateOrganisation({
        body: organisation,
        pathParams: { name: org_name },
        headerParams: { [REAUTH_HEADER]: reauth?.() },
      }),
    // A save rejected part way may have closed listeners or changed hunts.
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.orgs.default(),
      });
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.orgs.org(),
      });
      // An organisation's credentials count against the listeners they list.
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.ingest.listeners(),
      });
      // Your organisation is named by its display name, which a save can change.
      void queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.system.organisation(),
      });
    },
    onSuccess: (data, sent) => {
      if (awaitsReview(data)) {
        announceAwaitingReview(notification, huntsReviewTitle(org_name), {
          detail: REVIEW_DETAIL.orgUpdate,
          review: data,
        });
      }
      // Enable and disable send the switch without the organisation's IDs.
      const switched = sent.enabled ? 'enabled' : 'disabled';
      const onlySwitched =
        sent.org_ids === undefined && sent.enabled !== undefined;
      // Held by the app: the drawer or menu that saved may be gone.
      reportNotApplied(notification, {
        org: org_name,
        label: data.display_name || org_name,
        done: onlySwitched ? switched : 'saved',
        // The engine reconciles the apps only for a save of the IDs or the switch.
        reconciled: sent.org_ids != null || sent.enabled != null,
        write: data,
      });
      onSuccess?.(data);
    },
    onError: (error) => {
      onError?.(error);
    },
  });

  return { data, mutate, isPending, error, reset };
};
