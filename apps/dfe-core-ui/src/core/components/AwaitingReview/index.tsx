import type { ReviewFields } from '@/core/config/api/client.types';
import type { NotificationInstance } from 'antd/es/notification/interface';
import type { ReactNode } from 'react';

/** True when the engine saved the write on a review branch and main is unchanged. */
export const awaitsReview = (response: ReviewFields | undefined): boolean =>
  response?.review_required === true;

export const isWebAddress = (url: string | null | undefined): url is string =>
  typeof url === 'string' && /^https?:\/\//i.test(url);

export const AwaitingReviewNote = ({
  detail,
  review,
  children,
}: {
  detail?: string;
  review: ReviewFields;
  children?: ReactNode;
}) => (
  <div className="text-sm text-foreground-muted dark:text-dark-foreground-muted">
    {detail && <p className="m-0">{detail}</p>}
    {isWebAddress(review.pr_url) ? (
      <a href={review.pr_url} target="_blank" rel="noopener noreferrer">
        Open the review request
      </a>
    ) : review.review_branch ? (
      <p className="m-0">Review branch: {review.review_branch}</p>
    ) : (
      <p className="m-0">Ask your DFE administrator to review it.</p>
    )}
    {children}
  </div>
);

/** What a held write of each kind leaves behind. */
export const REVIEW_DETAIL = {
  alertAdd:
    'The destination is saved. It joins this hunt once a reviewer accepts the change.',
  alertRemove:
    'The change is saved for review. It stays on this hunt until a reviewer accepts it.',
  alertDeleted:
    'The destination is deleted. Its name stays on this hunt until a reviewer accepts the change.',
  alertDeletedAdd:
    'The destination is deleted. A change waiting for review would still add its name to this hunt.',
  huntCreate: 'It appears in Hunts once a reviewer accepts it.',
  huntSchedule:
    'The change is saved for review. Hunts keep the schedule they have until a reviewer accepts it.',
  huntUpdate:
    'The change is saved for review. The hunt in use stays as it was until a reviewer accepts it.',
  huntEnable:
    'The change is saved for review. The hunt stays stopped until a reviewer accepts it.',
  huntDisable:
    'The change is saved for review. The hunt keeps running until a reviewer accepts it.',
  huntDelete:
    'The delete is saved for review. The hunt stays listed until a reviewer accepts it.',
  sourceDeploy:
    'Nothing is applied yet. The engine deploys this version once a reviewer accepts it.',
  catalogueCreate:
    'Saved for review. Not in Sources until a reviewer accepts it.',
  helmVariableDelete:
    'The delete is saved for review. The variable stays set until a reviewer accepts it.',
  artifactDelete:
    'The delete is saved for review. The artefact stays in the Library until a reviewer accepts it.',
  appFileDelete:
    'The delete is saved for review. The app keeps the file until a reviewer accepts it.',
  appFileRelink:
    'The relink is saved for review. The app keeps its files as they were until a reviewer accepts it.',
  schemaCreate: 'The schema exists once a reviewer accepts it.',
  schemaVersionCreate:
    'Saved for review. The schema keeps the versions it had until a reviewer accepts it.',
  schemaVersionDelete:
    'The delete is saved for review. The version stays until a reviewer accepts it.',
  schemaUpdate:
    'The change is saved for review. The schema stays as it was until a reviewer accepts it.',
  schemaDelete:
    'The delete is saved for review. The schema stays listed until a reviewer accepts it.',
  fieldPromote:
    'Saved for review. The source keeps the schema it had until a reviewer accepts it.',
  orgCreate:
    'The organisation is created. Hunts that name it keep their old tenant IDs until a reviewer accepts the change.',
  orgUpdate:
    'The organisation is saved. Hunts that name it keep their old tenant IDs until a reviewer accepts the change.',
  orgDelete:
    'The organisation is deleted. Hunts that name it still read its tenant IDs until a reviewer accepts the change.',
  governanceCreate: 'It appears in the list once a reviewer accepts it.',
  governanceDelete:
    'The delete is saved for review. It stays listed until a reviewer accepts it.',
  ingestWrite:
    'The change is saved for review. The receiver keeps the rules it had until a reviewer accepts it.',
  ruleChoice:
    'The change is saved for review. The rule runs as before until a reviewer accepts it.',
  ruleGroupCreate: 'It appears in Groups once a reviewer accepts it.',
  ruleGroupWrite:
    'The change is saved for review. The group stays as it was until a reviewer accepts it.',
  ruleGroupDelete:
    'The delete is saved for review. The group stays listed until a reviewer accepts it.',
  defaultsApply:
    'Saved for review. Each source keeps the settings it had until a reviewer accepts it.',
} as const;

export const reviewTitle = (...names: string[]) =>
  `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} waiting for review`;

/** An organisation is written at once, and only the hunts naming it are held. */
export const huntsReviewTitle = (org: string) =>
  `Hunts naming ${org} are waiting for review`;

/** For a new object, which nothing here can tell has since been accepted. */
export const sentForReviewTitle = (name: string) =>
  `${name} was sent for review`;

type Notice = Parameters<NotificationInstance['open']>[0];
type Shown = {
  api: NotificationInstance;
  notice: Notice;
  /** Set on a notice kept under its own key, which the next one replaces. */
  key?: string;
  onClose?: () => void;
};

// The held notices on screen, so a drawer's form can move them out of its way.
const onScreen = new Map<string, Shown>();
let setAside: Shown[] = [];
let formsOpen = 0;
let announced = 0;

// Longer than a closing drawer takes to unmount its form and release the notice.
const SAY_BRIEFLY_AFTER_MS = 1000;

const show = (shown: Shown) => {
  const { api, notice, onClose } = shown;
  announced += 1;
  const key = shown.key ?? `awaiting-review-${announced}`;
  const config = {
    ...notice,
    key,
    // One taken down here has left the map first, so only a person's close counts.
    onClose: () => {
      if (onScreen.get(key) !== shown) return;
      onScreen.delete(key);
      onClose?.();
    },
  };
  onScreen.set(key, shown);
  if (shown.key) api.open(config);
  else api.info(config);
};

/** Takes down the notice kept under `key`, set aside or on screen. */
export const dropNotice = (key: string) => {
  setAside = setAside.filter((held) => held.key !== key);
  const up = onScreen.get(key);
  onScreen.delete(key);
  up?.api.destroy(key);
};

const showUnlessFormOpen = (shown: Shown) => {
  if (formsOpen === 0) show(shown);
  else setAside.push(shown);
};

/** Names a change held behind a drawer that stays open, clear of its buttons. */
const sayBriefly = (shown: Shown) =>
  setTimeout(() => {
    if (!setAside.includes(shown)) return;
    shown.api.info({
      title: shown.notice.title,
      description: 'Close this drawer to see the review request.',
      placement: 'top',
    });
  }, SAY_BRIEFLY_AFTER_MS);

/** Puts up the one notice kept under its key. An open drawer form holds it back. */
export const keepNotice = (shown: Shown & { key: string }) => {
  if (formsOpen > 0) dropNotice(shown.key);
  showUnlessFormOpen(shown);
};

/**
 * Takes the held notices down until the returned release is called, and every
 * other release with it. They come back then, review link and all.
 */
export const setAsideAwaitingReview = () => {
  formsOpen += 1;
  const shown = [...onScreen];
  onScreen.clear();
  shown.forEach(([key, { api }]) => api.destroy(key));
  setAside.push(...shown.map(([, held]) => held));

  return () => {
    formsOpen -= 1;
    if (formsOpen > 0) return;
    const back = setAside;
    setAside = [];
    back.forEach(show);
  };
};

/**
 * Stays on screen until closed, because a held change is still waiting after a
 * toast would have gone. An open drawer form holds it back or sets it aside. Bottom
 * right, because bottom left covers the sidebar's theme and settings buttons.
 */
export const announceAwaitingReview = (
  api: NotificationInstance,
  title: string,
  {
    detail,
    review,
    children,
  }: {
    detail: string;
    review: ReviewFields;
    children?: ReactNode;
  },
) => {
  const shown: Shown = {
    api,
    notice: {
      title,
      description: (
        <AwaitingReviewNote detail={detail} review={review}>
          {children}
        </AwaitingReviewNote>
      ),
      placement: 'bottomRight',
      duration: 0,
    },
  };
  showUnlessFormOpen(shown);
  if (setAside.includes(shown)) sayBriefly(shown);
};
