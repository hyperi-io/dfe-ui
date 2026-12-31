import { AwaitingReviewNote } from '@/core/components/AwaitingReview';
import { Drawer } from '@/core/components/Drawer';
import { DrawerSavedContext } from '@/core/components/Drawer/DrawerChangeContext';
import { NotificationCard } from '@/core/components/NotificationCard';
import { ChangeForm } from '@/Packs/components/ChangeForm';
import { Outcomes } from '@/Packs/components/Outcomes';
import { PackContents } from '@/Packs/components/PackContents';
import { RemovePack } from '@/Packs/components/RemovePack';
import { useCanWritePacks, usePack } from '@/Packs/hooks/packs';
import { useOutcomes, usePackWriting } from '@/Packs/hooks/write';
import {
  packState,
  packTitle,
  type ChangeName,
  type PackDetail,
} from '@/Packs/utils/pack';
import { LIST } from '@/Packs/utils/looks';
import { LoadError, Reading } from '@/Packs/utils/shared';
import { Button, Tag } from 'antd';
import { useContext, useState } from 'react';

const WAITING: Record<ChangeName, string> = {
  install: 'An install',
  update: 'An update',
  remove: 'A removal',
};

const Header = ({ pack }: { pack: PackDetail }) => {
  const { label, color } = packState(pack);
  const installed = pack.installed_version;

  return (
    <div className="flex flex-col items-start gap-1">
      <Tag color={color}>{label}</Tag>
      <p className="m-0">{pack.summary}</p>
      {installed ? (
        <p className="m-0">
          Version {installed} is installed for {pack.orgs.join(', ')}.
          {pack.update_available && ` The engine ships ${pack.version}.`}
        </p>
      ) : (
        pack.version && <p className="m-0">Version {pack.version}</p>
      )}
      {installed && pack.version === null && (
        <p className="m-0">
          This engine no longer ships the pack, so it can only be removed.
        </p>
      )}
      {pack.licence && <p className="m-0">Licence: {pack.licence}</p>}
    </div>
  );
};

const Actions = ({
  pack,
  blocked,
  onChoose,
}: {
  pack: PackDetail;
  blocked: boolean;
  onChoose: (change: ChangeName) => void;
}) => {
  const installed = Boolean(pack.installed_version);
  const update = pack.update_available
    ? `Update to ${pack.version}`
    : 'Change settings';
  const button = (change: ChangeName, label: string) => (
    <Button
      type={change === 'remove' ? 'default' : 'primary'}
      danger={change === 'remove'}
      disabled={blocked}
      onClick={() => onChoose(change)}
    >
      {label}
    </Button>
  );

  return (
    <div className="flex flex-wrap gap-2">
      {!installed && pack.version && button('install', 'Install')}
      {installed && pack.version && button('update', update)}
      {installed && button('remove', 'Remove')}
    </div>
  );
};

type Read = Pick<
  ReturnType<typeof usePack>,
  'data' | 'error' | 'failureReason' | 'dataUpdatedAt' | 'refetch'
>;

const Body = ({
  name,
  detail,
  mode,
  setMode,
  writing,
  onGone,
}: {
  name: string;
  detail: Read;
  mode: ChangeName | null;
  setMode: (mode: ChangeName | null) => void;
  writing: boolean;
  onGone: () => void;
}) => {
  const markDrawerSaved = useContext(DrawerSavedContext);
  const { canWrite, why } = useCanWritePacks();
  const { outcomes } = useOutcomes();

  const failed = detail.error && (
    <LoadError
      what={`the pack ${name}`}
      error={detail.error}
      onRetry={() => void detail.refetch()}
    />
  );
  const pack = detail.data;
  if (!pack) return failed || <Reading failure={detail.failureReason} />;

  const written = outcomes.findLast(({ pack: of }) => of === name);
  // The buttons wait for a read made after the last write.
  const unread = Boolean(written && written.at > detail.dataUpdatedAt);
  const review = pack.review;
  const blocked =
    !canWrite || Boolean(review) || Boolean(failed) || unread || writing;
  // Its form goes with it, so leaving loses nothing typed.
  const close = () => {
    markDrawerSaved?.();
    setMode(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {failed}
      <Outcomes pack={name} />
      {review && (
        <NotificationCard
          type="warning"
          title={`${WAITING[review.change]} is waiting for review`}
          description={
            <AwaitingReviewNote
              detail="The pack can't be changed here until the review is merged or its branch is deleted from the deploy repo, even if the review is closed."
              review={{ pr_url: review.url, review_branch: review.branch }}
            />
          }
        />
      )}
      {pack.problem && (
        <NotificationCard
          type="error"
          title="This pack has a problem"
          description={pack.problem}
        />
      )}
      {!!pack.unfinished?.length && (
        <NotificationCard
          type="warning"
          title="The engine's last background pass left work undone"
          description={
            <>
              <ul className={LIST}>
                {pack.unfinished.map((one) => (
                  <li key={one}>{one}</li>
                ))}
              </ul>
              <p className="m-0">
                It tries again on its next pass. This can be about another pack
                or a source.
              </p>
            </>
          }
        />
      )}
      <Header pack={pack} />
      {mode === 'remove' && (
        <RemovePack
          pack={pack}
          blocked={blocked}
          onClose={close}
          // One the engine no longer ships has no page once it's removed.
          onRemoved={pack.version === null ? onGone : close}
        />
      )}
      {(mode === 'install' || mode === 'update') && (
        <ChangeForm
          pack={pack}
          change={mode}
          blocked={blocked}
          onClose={close}
        />
      )}
      {mode === null && (
        <>
          <Actions pack={pack} blocked={blocked} onChoose={setMode} />
          {!canWrite && <p className="m-0">{why}</p>}
          <PackContents pack={pack} />
        </>
      )}
    </div>
  );
};

const Open = ({ name, onClose }: { name: string; onClose: () => void }) => {
  const [mode, setMode] = useState<ChangeName | null>(null);
  const writing = usePackWriting(name);
  // The one reader of the pack, which re-renders only for the fields read here.
  const {
    data: pack,
    error,
    failureReason,
    dataUpdatedAt,
    refetch,
  } = usePack(name);
  const detail = { data: pack, error, failureReason, dataUpdatedAt, refetch };

  return (
    <Drawer
      title={pack ? packTitle(pack) : name}
      open
      onClose={() => {
        if (!writing) onClose();
      }}
      closable={!writing}
      keyboard={!writing}
      preventClickaway={{
        enabled: !writing && (mode === 'install' || mode === 'update'),
        title: 'Unsaved changes',
      }}
    >
      <Body
        name={name}
        detail={detail}
        mode={mode}
        setMode={setMode}
        writing={writing}
        onGone={onClose}
      />
    </Drawer>
  );
};

export const PackDrawer = ({
  name,
  onClose,
}: {
  name: string | null;
  onClose: () => void;
}) => name && <Open key={name} name={name} onClose={onClose} />;
