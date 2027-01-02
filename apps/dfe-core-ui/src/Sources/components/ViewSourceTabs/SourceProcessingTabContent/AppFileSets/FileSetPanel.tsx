'use client';

import {
  ValidationFeedback,
  WriteResultFeedback,
} from '@/core/components/WriteResultFeedback';
import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { useDeleteAppFile } from '@/core/hooks/apps/files/useDeleteAppFile';
import { useDryRunAppFile } from '@/core/hooks/apps/files/useDryRunAppFile';
import { useFetchAppFile } from '@/core/hooks/apps/files/useFetchAppFile';
import { useFetchAppFileLinks } from '@/core/hooks/apps/files/useFetchAppFileLinks';
import { useFetchAppFiles } from '@/core/hooks/apps/files/useFetchAppFiles';
import { useRelinkAppFiles } from '@/core/hooks/apps/files/useRelinkAppFiles';
import { useUpdateAppFile } from '@/core/hooks/apps/files/useUpdateAppFile';
import { TAppFileSet } from '@/core/hooks/apps/instances/useFetchApps/types';
import { AnnotatedAceEditor } from '@/core/components/AceEditor/AnnotatedAceEditor';
import { NotificationCard } from '@/core/components/NotificationCard';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { RbacProtected } from '@/core/components/RbacProtected';
import { WriteConflictNotice } from '@/core/components/WriteConflictNotice';
import {
  getApiErrorResponseBody,
  getApiWriteConflict,
} from '@/core/config/api/client';
import {
  IconAlertTriangle,
  IconPlayerPlay,
  IconPlus,
  IconRefresh,
  IconTrash,
} from '@repo/dfe-icons';
import { App, Button, Input, Spin, Tag } from 'antd';
import { useState } from 'react';
import { aceModeForFile } from './aceMode';
import { DryRunResult } from './DryRunResult';
import { LinkArtifactDrawer } from './LinkArtifactDrawer';

const NEW_FILE = Symbol('new-file');

/**
 * One declared file set: the files in it, an editor over them, and the
 * library links that produced them.
 *
 * Everything about the set - which extensions it takes, what language it is,
 * whether a write needs a pod roll - comes from the app manifest via
 * `GET /api/v1/apps`. Nothing here knows which app it is looking at.
 */
export const FileSetPanel = ({
  service,
  instance,
  fileSet,
}: {
  service: string;
  instance: string;
  fileSet: TAppFileSet;
}) => {
  const setName = fileSet.name;
  const { notification, modal } = App.useApp();
  const [selected, setSelected] = useState<string | typeof NEW_FILE | null>(
    null,
  );
  const [draftName, setDraftName] = useState('');
  // null means nothing unsaved. The etag is the revision the text was typed over.
  const [draft, setDraft] = useState<{
    text: string;
    etag?: string | null;
  } | null>(null);
  // The write a review holds, so a second press doesn't send it again.
  const [submitted, setSubmitted] = useState<{
    name: string;
    content: string;
  } | null>(null);

  const {
    data: files,
    isLoading,
    error,
    refetch: rereadFiles,
  } = useFetchAppFiles({
    service,
    instance,
    setName,
  });
  const {
    data: links,
    error: linksError,
    refetch: rereadLinks,
  } = useFetchAppFileLinks({
    service,
    instance,
    setName,
  });

  const isNewFile = selected === NEW_FILE;
  const selectedName = isNewFile ? draftName : (selected ?? '');

  const {
    data: file,
    isFetching: isRereading,
    error: fileError,
    refetch: rereadFile,
  } = useFetchAppFile({
    service,
    instance,
    setName,
    filename: isNewFile ? '' : (selected ?? ''),
  });

  // Repo-wide, so any loaded file guards any write here. A new file has none
  // loaded, which leaves that first write unguarded - the engine allows it.
  const etag = draft?.etag ?? file?.etag;
  const content = draft?.text ?? file?.content ?? '';

  const {
    data: writeResult,
    mutate: writeFile,
    isPending: isWriting,
    error: writeError,
    reset: resetWrite,
  } = useUpdateAppFile({
    service,
    instance,
    setName,
    filename: selectedName,
    etag,
    onSuccess: (response) => {
      // A held write is not on main, so the text stays in the editor.
      if (awaitsReview(response)) {
        setSubmitted({ name: selectedName, content });
        return;
      }
      if (isNewFile) setSelected(draftName);
      setDraft(null);
    },
  });
  const {
    data: deleteResult,
    mutate: deleteFile,
    isPending: isDeleting,
    error: deleteError,
    reset: resetDelete,
  } = useDeleteAppFile({
    service,
    instance,
    setName,
    etag,
    onSuccess: (response, filename) => {
      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(`${instance}/${filename}`),
          { detail: REVIEW_DETAIL.appFileDelete, review: response },
        );
        return;
      }
      setSelected(null);
      setDraft(null);
    },
  });
  const {
    data: dryRunResult,
    mutate: dryRun,
    isPending: isDryRunning,
    error: dryRunError,
    reset: resetDryRun,
  } = useDryRunAppFile({ service, instance, setName });
  const {
    data: relinkResult,
    mutate: relink,
    isPending: isRelinking,
    error: relinkError,
    reset: resetRelink,
  } = useRelinkAppFiles({
    service,
    instance,
    setName,
    etag: file?.etag,
    onSuccess: (response) => {
      if (awaitsReview(response)) {
        announceAwaitingReview(
          notification,
          reviewTitle(`${instance}/${setName}`),
          { detail: REVIEW_DETAIL.appFileRelink, review: response },
        );
      }
    },
  });

  const resetOutcomes = () => {
    resetWrite();
    resetDelete();
    resetRelink();
    resetDryRun();
  };

  const startNewFile = () => {
    resetOutcomes();
    setSubmitted(null);
    setSelected(NEW_FILE);
    setDraftName('');
    setDraft({ text: '' });
  };

  const openFile = (name: string) => {
    resetOutcomes();
    setSubmitted(null);
    setSelected(name);
    setDraft(null);
  };

  const isSubmitted =
    submitted?.name === selectedName && submitted.content === content;
  const isDirty =
    draft !== null &&
    !isSubmitted &&
    (draft.text !== (isNewFile ? '' : (file?.content ?? '')) ||
      (isNewFile && draftName !== ''));
  const leaveDraft = (leave: () => void) => {
    if (!isDirty) {
      leave();
      return;
    }
    modal.confirm({
      title: 'Discard unsaved changes?',
      okText: 'Discard',
      onOk: leave,
    });
  };

  const linkFor = (name: string) => links?.find((link) => link.name === name);
  // Every write can be rejected for a stale revision, so all share one notice.
  const failure = writeError ?? deleteError ?? relinkError;
  const conflict = getApiWriteConflict(failure);
  const writeMessage = conflict
    ? undefined
    : (getApiErrorResponseBody(failure)?.detail ?? failure?.message);
  const dryRunMessage =
    getApiErrorResponseBody(dryRunError)?.detail ?? dryRunError?.message;

  if (isLoading) return <Spin size="small" />;

  const isBusy = isWriting || isDeleting || isRelinking;
  // Writing over a file that was never read would replace it with what the editor shows.
  const isUnread = !isNewFile && selected !== null && !file;
  const isStale = !!error || (!isNewFile && !!fileError);
  const isNameTaken =
    isNewFile && !!files?.some((entry) => entry.name === draftName);

  const reload = async () => {
    resetOutcomes();
    const reread = await rereadFile();
    setDraft((current) =>
      current ? { text: current.text, etag: reread.data?.etag } : current,
    );
  };

  if (error && !files) {
    return (
      <NotificationCard
        type="error"
        title={`Could not read the ${setName} files`}
        description={error.message}
      />
    );
  }

  return (
    <div className="@container flex flex-col gap-3">
      {error && (
        <ReadErrorNotice
          title={`Could not read the ${setName} files`}
          error={error}
          onRetry={() => void rereadFiles()}
        />
      )}
      {linksError && (
        <ReadErrorNotice
          title={
            links
              ? 'Could not read the library links again, so the marks may be old'
              : 'Could not read the library links, so none are marked'
          }
          error={linksError}
          onRetry={() => void rereadLinks()}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-foreground/60 dark:text-dark-foreground/60 text-sm">
          {`Read from ${fileSet.directory_setting || 'the app defaults'}. Accepts ${fileSet.suffixes.join(', ')}.`}
        </p>
        <div className="flex gap-2">
          <RbacProtected action={RbacProtected.rbacActions.helmvars_write}>
            <RbacProtected.Unrestricted>
              <Button
                size="small"
                icon={<IconPlus />}
                disabled={isBusy || !!error}
                onClick={() => leaveDraft(startNewFile)}
              >
                New file
              </Button>
              <LinkArtifactDrawer
                service={service}
                instance={instance}
                setName={setName}
                suffixes={fileSet.suffixes}
              />
              <Button
                size="small"
                icon={<IconRefresh />}
                loading={isRelinking}
                disabled={isBusy || !!error}
                onClick={() => {
                  resetOutcomes();
                  relink();
                }}
              >
                Relink all
              </Button>
            </RbacProtected.Unrestricted>
          </RbacProtected>
        </div>
      </div>

      {/* No file is open to carry a conflict notice, so the refusal is shown whole. */}
      {selected === null && failure && (
        <NotificationCard
          type="error"
          icon={<IconAlertTriangle />}
          title={getApiErrorResponseBody(failure)?.detail ?? failure.message}
        />
      )}
      {[deleteResult, relinkResult].map(
        (result, index) =>
          result &&
          !awaitsReview(result) && (
            <WriteResultFeedback key={index} result={result} />
          ),
      )}

      {/* Side by side needs room for both, or the editor has no width. */}
      <div className="flex flex-col gap-4 @lg:flex-row">
        <ul className="flex w-full flex-col gap-1 @lg:w-56 @lg:shrink-0">
          {(files ?? []).map((entry) => {
            const link = linkFor(entry.name);
            return (
              <li key={entry.name}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    if (entry.name === selected) return;
                    leaveDraft(() => openFile(entry.name));
                  }}
                  aria-current={selected === entry.name}
                  className="bg-foreground/5 dark:bg-dark-foreground/5 flex w-full flex-col gap-1 rounded-md px-3 py-2 text-left"
                >
                  <span className="font-mono text-sm">{entry.name}</span>
                  <span className="flex flex-wrap gap-1">
                    <Tag>{`${entry.size_bytes} B`}</Tag>
                    {link && (
                      <Tag color="blue">
                        {link.tag
                          ? `${link.artifact}@${link.tag}`
                          : `${link.artifact}@${link.version}`}
                      </Tag>
                    )}
                    {link?.drift && <Tag color="orange">edited locally</Tag>}
                    {link?.outdated && <Tag color="gold">outdated</Tag>}
                    {link?.missing && <Tag color="red">artefact missing</Tag>}
                  </span>
                </button>
              </li>
            );
          })}
          {(files ?? []).length === 0 && (
            <li className="text-foreground/50 dark:text-dark-foreground/50 text-sm">
              No files yet.
            </li>
          )}
        </ul>

        <div className="min-w-0 flex-1">
          {selected === null ? (
            <NotificationCard
              type="info"
              variant="subtle"
              title="Select a file to edit it"
              description={`A change here is a git commit. ${
                fileSet.reload === 'hot'
                  ? 'This app reloads it without a restart.'
                  : 'This app picks it up when the pod rolls.'
              }`}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {isNewFile && (
                <Input
                  value={draftName}
                  disabled={isBusy}
                  status={isNameTaken ? 'error' : undefined}
                  onChange={(event) => {
                    resetOutcomes();
                    setDraftName(event.target.value);
                  }}
                  placeholder={`filename${fileSet.suffixes[0] ?? ''}`}
                  aria-label="New filename"
                />
              )}
              {isNameTaken && (
                <NotificationCard
                  type="error"
                  title={`${draftName} already exists. Open it from the list to change it.`}
                />
              )}
              {!isNewFile && fileError && (
                <ReadErrorNotice
                  title={`Could not read ${selectedName}`}
                  error={fileError}
                  onRetry={() => void rereadFile()}
                />
              )}

              <AnnotatedAceEditor
                name={`${setName}-editor`}
                mode={aceModeForFile(selectedName, fileSet.language)}
                height="480px"
                value={content}
                readOnly={isBusy || isUnread}
                onChange={(text) => {
                  // A dry run answers for the text it was sent.
                  resetDryRun();
                  setDraft((current) => ({
                    text,
                    etag: current ? current.etag : file?.etag,
                  }));
                }}
                downloadFileName={selectedName || undefined}
              />

              {conflict && (
                <WriteConflictNotice
                  conflict={conflict}
                  // The draft is deliberately left in the editor - the operator
                  // decides whether it still applies to what landed.
                  onReload={() => void reload()}
                  isReloading={isRereading}
                />
              )}

              {writeMessage && (
                <NotificationCard
                  type="error"
                  icon={<IconAlertTriangle />}
                  title={writeMessage}
                />
              )}
              {writeResult && (
                <>
                  <ValidationFeedback validation={writeResult.validation} />
                  <WriteResultFeedback result={writeResult} />
                </>
              )}
              {dryRunMessage && (
                <NotificationCard type="error" title={dryRunMessage} />
              )}
              {dryRunResult && <DryRunResult result={dryRunResult} />}

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  icon={<IconPlayerPlay />}
                  loading={isDryRunning}
                  disabled={!selectedName || isUnread}
                  onClick={() =>
                    dryRun({
                      name: selectedName,
                      content,
                      // Empty means the instance itself, which for a
                      // source-bound app IS the source.
                      source: '',
                      limit: 10,
                    })
                  }
                >
                  Dry run
                </Button>
                <RbacProtected
                  action={RbacProtected.rbacActions.helmvars_write}
                >
                  <RbacProtected.Unrestricted>
                    {!isNewFile && (
                      <Button
                        danger
                        icon={<IconTrash />}
                        loading={isDeleting}
                        disabled={isBusy || isUnread || isStale}
                        onClick={() => {
                          const remove = () => {
                            resetOutcomes();
                            deleteFile(selectedName);
                          };
                          if (!isDirty) {
                            remove();
                            return;
                          }
                          modal.confirm({
                            title: `Delete ${selectedName}?`,
                            content: 'Your uncommitted changes are lost too.',
                            okText: 'Delete file',
                            onOk: remove,
                          });
                        }}
                      >
                        Delete
                      </Button>
                    )}
                    <Button
                      type="primary"
                      loading={isWriting}
                      disabled={
                        !selectedName ||
                        isBusy ||
                        isUnread ||
                        isStale ||
                        isNameTaken ||
                        isSubmitted
                      }
                      onClick={() => {
                        resetDelete();
                        resetRelink();
                        writeFile({ content });
                      }}
                    >
                      Commit file
                    </Button>
                  </RbacProtected.Unrestricted>
                </RbacProtected>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
