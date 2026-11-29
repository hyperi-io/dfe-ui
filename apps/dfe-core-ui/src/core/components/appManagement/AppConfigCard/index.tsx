'use client';

import { NotificationCard } from '@/core/components/NotificationCard';
import { RbacProtected } from '@/core/components/RbacProtected';
import { SectionCard } from '@/core/components/SectionCard';
import { WriteConflictNotice } from '@/core/components/WriteConflictNotice';
import { WriteResultFeedback } from '@/core/components/WriteResultFeedback';
import {
  getApiErrorResponseBody,
  getApiWriteConflict,
} from '@/core/config/api/client';
import { useFetchAppConfig } from '@/core/hooks/apps/config/useFetchAppConfig';
import { TAppConfigField } from '@/core/hooks/apps/config/useFetchAppConfig/types';
import { useClearAppConfig } from '@/core/hooks/apps/config/useClearAppConfig';
import { useUpdateAppConfig } from '@/core/hooks/apps/config/useUpdateAppConfig';
import { IconAlertTriangle } from '@repo/dfe-icons';
import { Button, Collapse, Spin, Tag } from 'antd';
import { useMemo, useState } from 'react';
import { CustomEnvEditor } from './CustomEnvEditor';
import { SchemaField } from './SchemaField';
import {
  buildChanges,
  ENV_ROOT,
  fieldErrorFrom,
  groupFields,
  isOverride,
  sectionNameFor,
  TFieldError,
} from './appConfig';

const NO_CONTRACT_TITLE = 'No options are declared for this app';
const NO_CONTRACT_BODY =
  'This deployment ships no list of options for the app, so there is nothing to show.';

/**
 * Every `config.*` option an app declares, for one instance.
 *
 * The fourth app-management area, beside status, scaling and history. Generic
 * across every app on purpose: what an app declares is data the engine serves
 * from the container contract, so nothing here is keyed on an app's name.
 *
 * An option nobody has set renders its default as placeholder text and holds no
 * draft, so opening this page and saving cannot turn a set of defaults into a
 * set of overrides.
 */
export const AppConfigCard = ({
  service,
  instance,
}: {
  service: string;
  instance: string;
}) => {
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [openSections, setOpenSections] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [localError, setLocalError] = useState<TFieldError | null>(null);

  const {
    data: config,
    isLoading,
    isFetching,
    error,
    refetch: refetchAppConfigAfterConflict,
  } = useFetchAppConfig({ service, instance });

  const {
    data: savedResult,
    mutate: updateConfig,
    isPending: isSaving,
    error: saveError,
    reset: resetSaveResult,
  } = useUpdateAppConfig({
    service,
    instance,
    etag: config?.etag,
    onSuccess: () => {
      setDrafts({});
      setAdded([]);
    },
  });

  const {
    data: clearedResult,
    mutate: clearConfig,
    isPending: isClearing,
    error: clearError,
    reset: resetClearResult,
  } = useClearAppConfig({ service, instance, etag: config?.etag });

  // A save and a reset are both commits to the deploy repo, so they share one
  // result and one error. Each starts by clearing the other's.
  const writeResult = savedResult ?? clearedResult;
  const updateError = saveError ?? clearError;
  const isPending = isSaving || isClearing;
  // Until the read after a commit lands, `config.etag` is the revision before it,
  // so a write sent in that window would be refused as stale.
  const busy = isPending || (isFetching && writeResult !== undefined);
  const resetWriteResult = () => {
    resetSaveResult();
    resetClearResult();
  };

  const fields = useMemo<TAppConfigField[]>(
    () => config?.fields ?? [],
    [config],
  );
  const sections = useMemo(() => groupFields(fields), [fields]);
  const fieldsByPath = useMemo(
    () => new Map(fields.map((field) => [field.path, field])),
    [fields],
  );

  const setDraft = (path: string, value: unknown) => {
    setLocalError(null);
    resetWriteResult();
    setDrafts((current) => {
      const next = { ...current };
      if (value === undefined) {
        delete next[path];
      } else {
        next[path] = value;
      }
      return next;
    });
  };

  // The removal is committed, so any edit still drafted for the option goes with
  // it. The result of the reset stays on screen.
  const resetOption = (path: string) => {
    resetWriteResult();
    setLocalError(null);
    clearConfig([path], {
      onSuccess: () =>
        setDrafts((current) => {
          const next = { ...current };
          delete next[path];
          return next;
        }),
    });
  };

  const discardAdded = (name: string) => {
    setAdded((current) => current.filter((entry) => entry !== name));
    setDraft(`extraEnv.${name}`, undefined);
  };

  if (isLoading) {
    return (
      <SectionCard title="Settings">
        <Spin size="small" />
      </SectionCard>
    );
  }

  if (error || !config) {
    return (
      <SectionCard title="Settings">
        <NotificationCard
          type="error"
          title="Could not read the app's options"
          description={error?.message}
        />
      </SectionCard>
    );
  }

  if (!config.available) {
    return (
      <SectionCard title="Settings">
        <NotificationCard
          type="info"
          icon={<IconAlertTriangle />}
          title={NO_CONTRACT_TITLE}
          description={NO_CONTRACT_BODY}
        />
      </SectionCard>
    );
  }

  // A refusal names the path it refused, so the reason lands on that box. A
  // local JSON parse failure is reported the same way, before any request.
  const refusal = fieldErrorFrom(updateError);
  const fieldError = localError ?? refusal;
  // Only a path actually on screen can carry its own message. A refusal naming
  // anything else falls back to the card, rather than being hung on a box that
  // is not rendered and vanishing.
  const shownPaths = new Set([
    ...fields.map((field) => field.path),
    ...(config.custom ?? []).map((entry) => entry.path),
    ...added.map((name) => `${ENV_ROOT}.${name}`),
  ]);
  const onField = fieldError !== null && shownPaths.has(fieldError.path);
  const errorFor = (path: string) =>
    onField && fieldError?.path === path ? fieldError.message : undefined;
  // The section holding a refused option opens, so its reason is on screen
  const errorSection =
    onField && fieldError ? sectionNameFor(fieldError.path) : undefined;
  const activeSections =
    errorSection && !openSections.includes(errorSection)
      ? [...openSections, errorSection]
      : openSections;

  const conflict = getApiWriteConflict(updateError);
  const cardMessage =
    conflict || onField
      ? undefined
      : (getApiErrorResponseBody(updateError)?.detail ??
        updateError?.message ??
        // A write that never left the browser still has to say why.
        (fieldError ? `${fieldError.path}: ${fieldError.message}` : undefined));

  const pendingCount = Object.keys(drafts).length;

  const handleSave = () => {
    resetWriteResult();
    setLocalError(null);
    const built = buildChanges(drafts, fieldsByPath);
    if (!built.ok) {
      setLocalError({ path: built.path, message: built.reason });
      return;
    }
    if (Object.keys(built.changes).length === 0) return;
    updateConfig({ changes: built.changes });
  };

  const reloadAfterConflict = () => {
    resetWriteResult();
    void refetchAppConfigAfterConflict();
  };

  return (
    <SectionCard title="Settings">
      <RbacProtected action={RbacProtected.rbacActions.helmvars_write}>
        <RbacProtected.Unrestricted>
          <div className="flex flex-col gap-4">
            <Collapse
              activeKey={activeSections}
              onChange={(keys) =>
                setOpenSections(Array.isArray(keys) ? keys : [keys])
              }
              items={sections.map((section) => {
                const overridden = section.fields.filter(isOverride).length;
                const unsaved = section.fields.filter(
                  (field) => field.path in drafts,
                ).length;
                return {
                  key: section.name,
                  label: (
                    <span className="text-sm font-semibold capitalize">
                      {section.name}
                    </span>
                  ),
                  extra: (
                    <>
                      {overridden > 0 && <Tag>{overridden} overridden</Tag>}
                      {unsaved > 0 && <Tag color="blue">{unsaved} unsaved</Tag>}
                    </>
                  ),
                  children: section.fields.map((field) => (
                    <SchemaField
                      key={field.path}
                      field={field}
                      draft={drafts[field.path]}
                      onChange={(value) => setDraft(field.path, value)}
                      onReset={() => resetOption(field.path)}
                      busy={busy}
                      errorMessage={errorFor(field.path)}
                    />
                  )),
                };
              })}
            />

            <CustomEnvEditor
              custom={config.custom ?? []}
              added={added}
              drafts={drafts}
              onSetDraft={setDraft}
              onAdd={(name) => setAdded((current) => [...current, name])}
              onDiscardAdded={discardAdded}
              errorFor={errorFor}
              disabled={busy}
            />

            {config.unknown && config.unknown.length > 0 && (
              <NotificationCard
                type="warning"
                icon={<IconAlertTriangle />}
                title="Values in the deploy repo that the app does not declare"
                description={config.unknown
                  .map((entry) => entry.path)
                  .join(', ')}
              />
            )}

            {conflict && (
              <WriteConflictNotice
                conflict={conflict}
                onReload={reloadAfterConflict}
                isReloading={isFetching}
              />
            )}

            {cardMessage && (
              <NotificationCard type="error" title={cardMessage} />
            )}

            {/* WriteResultFeedback says "Committed" rather than saved, names
                the commit and says when the process sees it -- this write is a
                commit in the deploy repo, not a live change. */}
            {writeResult && <WriteResultFeedback result={writeResult} />}

            {writeResult?.custom_env && (
              <NotificationCard
                type="info"
                variant="subtle"
                title="How the custom environment reaches the app"
                description={writeResult.custom_env}
              />
            )}

            <div className="flex justify-end">
              <Button
                type="primary"
                loading={isPending}
                disabled={busy || pendingCount === 0}
                onClick={handleSave}
              >
                {pendingCount === 0
                  ? 'Save settings'
                  : `Save ${pendingCount} change${pendingCount === 1 ? '' : 's'}`}
              </Button>
            </div>
          </div>
        </RbacProtected.Unrestricted>
        <RbacProtected.Restricted>
          <RbacProtected.RestrictedRoute />
        </RbacProtected.Restricted>
      </RbacProtected>
    </SectionCard>
  );
};
