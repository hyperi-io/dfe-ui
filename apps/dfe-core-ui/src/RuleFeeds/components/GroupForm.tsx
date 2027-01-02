import {
  announceAwaitingReview,
  awaitsReview,
  REVIEW_DETAIL,
  reviewTitle,
} from '@/core/components/AwaitingReview';
import { Form } from '@/core/components/Form';
import { FormNotification } from '@/core/components/FormNotification';
import { OrganisationSelect } from '@/core/components/OrganisationSelect';
import { RbacProtected } from '@/core/components/RbacProtected';
import { TagsBox } from '@/core/components/TagsBox';
import { apiClient } from '@/core/config/api';
import { getApiErrorResponseBody } from '@/core/config/api/client';
import { API_CONFIG } from '@/core/config/api/endpoints';
import { QUERY_KEYS } from '@/core/config/api/endpoints/queryKeys';
import { FEED_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { LoadError } from '@/RuleFeeds/components/LoadError';
import { PreviewItems } from '@/RuleFeeds/components/PreviewItems';
import { WriteProblem } from '@/RuleFeeds/components/WriteProblem';
import {
  useCanWriteGroups,
  useFeedOptions,
  usePreviewGroup,
  useSaveGroup,
} from '@/RuleFeeds/hooks/groups';
import {
  labelValues,
  SIGMA_LABELS,
  toGroup,
  type GroupValues,
} from '@/RuleFeeds/utils/group';
import { count } from '@/RuleFeeds/utils/words';
import { isStale } from '@/RuleFeeds/utils/writeProblem';
import { IconPlus, IconTrash } from '@repo/dfe-icons';
import { useQuery } from '@tanstack/react-query';
import {
  App,
  AutoComplete,
  Button,
  Input,
  Radio,
  type AutoCompleteProps,
} from 'antd';
import { useState } from 'react';

const SUGGESTED_FROM = 1000;

const isNameRefusal = (error: unknown) =>
  ['name_taken', 'resource_exists'].includes(
    getApiErrorResponseBody(error)?.code ?? '',
  );

/** The labels to offer for a feed, from its type and a page of its items. */
const useLabelSuggestions = (feed: string, type?: string) => {
  const page = useQuery({
    queryKey: [...QUERY_KEYS.ruleFeeds.items(feed), { labels: true }],
    queryFn: ({ signal }) =>
      apiClient.get(API_CONFIG.ruleFeeds.items, {
        pathParams: { name: feed },
        queryParams: { page_size: SUGGESTED_FROM },
        signal,
      }),
    // A type is known only to a caller who may list the feeds and their items.
    enabled: Boolean(type),
  });
  const items = page.data?.items ?? [];
  const partial = (page.data?.total_size ?? 0) > items.length;

  return {
    error: page.error,
    retry: () => void page.refetch(),
    labels: labelValues(type === 'sigma' ? SIGMA_LABELS : {}, items),
    note: partial
      ? `Suggestions come from the first ${count(items.length)} rules of the feed. Any other value can be typed.`
      : null,
  };
};

/** An AutoComplete that stays shut where its suggestions arrive after it is left. */
const SuggestBox = ({ onFocus, onBlur, ...props }: AutoCompleteProps) => {
  const [focused, setFocused] = useState(false);
  // Held here because a click asks to open before the box reads as focused.
  const [wanted, setWanted] = useState(false);

  return (
    <AutoComplete
      {...props}
      open={focused && wanted}
      onOpenChange={setWanted}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
};

/** A label is any text, so one such as `constructor` must not reach the prototype. */
const valuesOf = (labels: Record<string, string[]>, label: string) =>
  Object.hasOwn(labels, label) ? (labels[label] ?? []) : [];

const LabelRows = ({ labels }: { labels: Record<string, string[]> }) => (
  <Form.List name="labels">
    {(rows, { add, remove }) => (
      <div className="flex flex-col gap-2">
        {rows.map(({ key, name }) => (
          <div key={key} className="flex items-start gap-2">
            <Form.Item
              name={[name, 'label']}
              rules={[{ required: true, message: 'Name the label' }]}
              className="w-32"
            >
              <SuggestBox
                aria-label={`Label ${name + 1}`}
                placeholder="Label"
                options={Object.keys(labels).map((value) => ({ value }))}
              />
            </Form.Item>
            <Form.Item noStyle dependencies={[['labels', name, 'label']]}>
              {({ getFieldValue }) => (
                <Form.Item
                  name={[name, 'values']}
                  rules={[{ required: true, message: 'Give a value' }]}
                  className="flex-1"
                >
                  <TagsBox
                    aria-label={`Values ${name + 1}`}
                    placeholder="Values"
                    options={valuesOf(
                      labels,
                      getFieldValue(['labels', name, 'label']),
                    ).map((value) => ({ value, label: value }))}
                  />
                </Form.Item>
              )}
            </Form.Item>
            <Button
              aria-label={`Remove label ${name + 1}`}
              icon={<IconTrash />}
              onClick={() => remove(name)}
            />
          </div>
        ))}
        <Button
          className="self-start"
          icon={<IconPlus />}
          onClick={() => add()}
        >
          Add a label
        </Button>
      </div>
    )}
  </Form.List>
);

export const GroupForm = ({
  initial,
  etag,
  changed,
  onClose,
  onReload,
}: {
  initial: GroupValues;
  /** Null for a new group. */
  etag: string | null;
  /** The stored group has moved on from the one in this form. */
  changed?: boolean;
  onClose: () => void;
  onReload?: () => void;
}) => {
  const [form] = Form.useForm<GroupValues>();
  const { notification } = App.useApp();
  const canReadFeeds = RbacProtected.useRbac({
    action: RbacProtected.rbacActions.feeds_read,
  }).isAuthorized;
  const options = useFeedOptions(canReadFeeds);
  const feed = Form.useWatch('feed', form) ?? initial.feed;
  const mode = Form.useWatch('mode', form) ?? initial.mode;
  const type = options.feeds.find(({ name }) => name === feed)?.feed.type;
  const suggested = useLabelSuggestions(feed, type);
  const save = useSaveGroup();
  const canWrite = useCanWriteGroups();
  const preview = usePreviewGroup();
  // Show a rejected new name on the name field alone.
  const nameRefused = !etag && isNameRefusal(save.error);
  // A save of this form moves the group too, and a stale one says so itself.
  const sayChanged =
    changed && !save.isPending && !save.isSuccess && !isStale(save.error);

  const submit = (values: GroupValues) => {
    const name = etag ? initial.name : values.name;
    save.mutate(
      { name, group: toGroup(values), etag },
      {
        onSuccess: (response) => {
          if (response && awaitsReview(response)) {
            announceAwaitingReview(notification, reviewTitle(name), {
              detail: etag
                ? REVIEW_DETAIL.ruleGroupWrite
                : REVIEW_DETAIL.ruleGroupCreate,
              review: response,
            });
          } else {
            notification.success({ title: `Saved ${name}` });
          }
          onClose();
        },
        onError: (error) => {
          if (etag || !isNameRefusal(error)) return;
          form.setFields([
            {
              name: 'name',
              errors: [
                'A group of this name is already there, or is waiting for review.',
              ],
            },
          ]);
        },
      },
    );
  };

  const runPreview = async () => {
    try {
      await form.validateFields(['feed', 'labels', 'include'], {
        recursive: true,
      });
    } catch {
      return;
    }
    preview.mutate(toGroup(form.getFieldsValue(true)));
  };

  return (
    <Form<GroupValues>
      form={form}
      initialValues={initial}
      onFinish={submit}
      onValuesChange={() => preview.reset()}
      disabled={save.isPending}
      className="flex flex-col gap-3"
    >
      <Form.Item
        name="name"
        label="Name"
        rules={[
          { required: true, message: 'Name the group' },
          {
            pattern: FEED_NAME_VALIDATOR.regex,
            message: FEED_NAME_VALIDATOR.message,
          },
        ]}
      >
        <Input disabled={etag !== null || save.isPending} />
      </Form.Item>
      <Form.Item
        name="feed"
        label="Feed"
        rules={[
          { required: true, message: 'Name the feed' },
          {
            pattern: FEED_NAME_VALIDATOR.regex,
            message: FEED_NAME_VALIDATOR.message,
          },
        ]}
      >
        <SuggestBox
          placeholder="The feed to pick rules from"
          options={options.names.map((value) => ({ value }))}
        />
      </Form.Item>
      {options.error && (
        <LoadError
          what="the feeds to suggest"
          error={options.error}
          onRetry={options.retry}
        />
      )}
      <Form.Item name="mode" label="Pick rules">
        <Radio.Group
          options={[
            { value: 'labels', label: 'By their labels' },
            { value: 'listed', label: 'Only the ones listed by id' },
          ]}
        />
      </Form.Item>
      {mode === 'labels' && (
        <>
          <p className="m-0">
            A rule must have every label given here, with any one of its values.
            With no label, every rule of the feed is picked.
          </p>
          {suggested.error && (
            <LoadError
              what="the labels to suggest"
              error={suggested.error}
              onRetry={suggested.retry}
            />
          )}
          <LabelRows labels={suggested.labels} />
          {suggested.note && <p className="m-0">{suggested.note}</p>}
        </>
      )}
      <Form.Item
        name="include"
        label={mode === 'labels' ? 'Also these rule ids' : 'Rule ids'}
        rules={
          mode === 'listed'
            ? [{ required: true, message: 'List at least one rule id' }]
            : []
        }
      >
        <TagsBox placeholder="Type an id and press Enter" />
      </Form.Item>
      <Form.Item name="exclude" label="Never these rule ids">
        <TagsBox placeholder="Type an id and press Enter" />
      </Form.Item>
      <Form.Item
        name="orgs"
        label="Organisations"
        rules={[{ required: true, message: 'Pick an organisation' }]}
      >
        <OrganisationSelect mode="multiple" />
      </Form.Item>
      <WriteProblem error={preview.error} />
      {preview.data && <PreviewItems feed={feed} preview={preview.data} />}
      <WriteProblem
        error={nameRefused ? null : save.error}
        onReload={onReload}
      />
      {sayChanged && (
        <div className="flex flex-col items-start gap-2">
          <FormNotification
            text="This group changed since you opened it."
            type="warning"
          />
          <Button size="small" onClick={onReload}>
            Load the new one
          </Button>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={() => void runPreview()} loading={preview.isPending}>
          Preview
        </Button>
        <Button
          type="primary"
          htmlType="submit"
          loading={save.isPending}
          disabled={!canWrite}
        >
          {etag ? 'Save' : 'Create'}
        </Button>
      </div>
    </Form>
  );
};
