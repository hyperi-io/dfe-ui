import { AceEditor } from '@/core/components/AceEditor';
import { Form } from '@/core/components/Form';
import { NotificationCard } from '@/core/components/NotificationCard';
import { ReadErrorNotice } from '@/core/components/ReadErrorNotice';
import { useFetchApps } from '@/core/hooks/apps/instances/useFetchApps';
import { DisabledFields } from '@/Sources/components/CreateUpdateSourceForm';
import { FETCHER_TOPIC_LABELS } from '@/Sources/components/CreateUpdateSourceForm/sourceForm.schema';
import { IconInfoCircle } from '@repo/dfe-icons';
import { FormRule, Radio, Select } from 'antd';
import { getFetcherSourceTypes } from './helpers';

/** A label's `for` cannot name a radio group, so the group carries the same text itself. */
const TOPIC_LABEL = 'Topic';

export const FetcherFormSection = ({
  formValidation,
  disabledFields,
}: {
  disabledFields?: DisabledFields;
  formValidation: FormRule;
}) => {
  const {
    data: apps,
    isLoading,
    error: appsError,
    refetch: refetchApps,
  } = useFetchApps();
  const sourceTypes = getFetcherSourceTypes(apps);
  const hasSourceTypes = sourceTypes.length > 0;

  return (
    <>
      <NotificationCard
        icon={<IconInfoCircle />}
        description="A fetcher polls the source API and gets its own deployment, one per source"
      />

      {appsError && (
        <ReadErrorNotice
          title="Error fetching the deployed apps"
          error={appsError}
          onRetry={() => void refetchApps()}
        />
      )}

      <Form.Item
        name={['fetcher', 'source_type']}
        label="Source type"
        rules={[formValidation]}
        // The schema holds the rule in its fetcher refinement, so it derives no mark.
        required
        extra={
          hasSourceTypes || appsError
            ? undefined
            : 'No fetcher is deployed, so there are no source types to pick from'
        }
      >
        <Select
          loading={isLoading}
          disabled={!hasSourceTypes || undefined}
          showSearch
          placeholder="Select source type"
          options={sourceTypes.map((sourceType) => ({
            label: sourceType,
            value: sourceType,
          }))}
        />
      </Form.Item>

      <Form.Item
        name={['fetcher', 'topic']}
        label={TOPIC_LABEL}
        rules={[formValidation]}
        help="Its own topic gives this source its own table; main sends it to the shared table."
      >
        <Radio.Group
          aria-label={TOPIC_LABEL}
          disabled={disabledFields?.fetcher?.topic || undefined}
          options={Object.entries(FETCHER_TOPIC_LABELS).map(
            ([value, label]) => ({ label, value }),
          )}
        />
      </Form.Item>

      <Form.Item
        name={['fetcher', 'config']}
        label="Config"
        rules={[formValidation]}
        extra="Only the sources.<type> block, such as region, credentials and services. The engine sets enabled and topic. Credentials must be env: or vault: references, never literals."
      >
        <AceEditor name="fetcher_config" mode="yaml" height="300px" />
      </Form.Item>
    </>
  );
};
