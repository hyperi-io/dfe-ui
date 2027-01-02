import { useReauthGrant } from '@/core/hooks/useReauthGrant';
import { AccountGroupSelect } from '@/core/components/AccountGroupSelect';
import { Form } from '@/core/components/Form';
import { FormNotification } from '@/core/components/FormNotification';
import { NotificationCard } from '@/core/components/NotificationCard';
import {
  chosenOrg,
  OrgChoiceFormItem,
  type TOrgChoice,
} from '@/core/components/OrgChoiceFormItem';
import { useFetchYourOrganisation } from '@/core/hooks/useFetchYourOrganisation';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { STORE_NAME_VALIDATOR } from '@/core/validationSchemas/utils';
import { useCreateApiKey } from '@/Settings/hooks/apiKeys/useCreateApiKey';
import { TApiKeyCreateResponse } from '@/Settings/hooks/apiKeys/useCreateApiKey/types';
import { Button, Card, DatePicker, Input, Tag } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { useCallback, useState } from 'react';
import z from 'zod';
import { ApiKeyHiddenCopy } from './ApiKeyHiddenCopy';

dayjs.extend(utc);

const KEY_ORG_CHOICES: readonly TOrgChoice[] = ['none', 'own', 'customer'];

const expiryAtEndOfSelectedDay = (val: unknown): unknown => {
  if (val == null || val === '') {
    return undefined;
  }
  const selected = dayjs.isDayjs(val) ? val : dayjs(val as Date);
  if (!selected.isValid()) {
    return val;
  }
  return dayjs
    .utc()
    .year(selected.year())
    .month(selected.month())
    .date(selected.date())
    .hour(23)
    .minute(59)
    .second(59)
    .millisecond(999)
    .toDate();
};

const createApiKeyFormSchema = z.object({
  name: z
    .string({ message: 'Name is required' })
    .min(1, { message: 'Name is required' })
    .refine((v) => STORE_NAME_VALIDATOR.regex.test(v), {
      message: STORE_NAME_VALIDATOR.message('Name'),
    }),
  description: z
    .string({ message: 'Description is required' })
    .min(1, { message: 'Description is required' }),
  groups: z.array(z.string()).optional(),
  org: z.string().optional().nullable(),
  org_choice: z.enum(['none', 'own', 'customer']).optional(),
  expires_at: z.preprocess(
    expiryAtEndOfSelectedDay,
    z
      .date()
      .optional()
      .refine(
        (date) =>
          date === undefined ||
          !dayjs.utc(date).startOf('day').isBefore(dayjs.utc().startOf('day')),
        { message: 'The expiry date cannot be in the past' },
      ),
  ),
});

export type CreateApiKeyFormSchema = z.infer<typeof createApiKeyFormSchema>;

const disablePastExpiryDates = (current: Dayjs) =>
  current != null && current.startOf('day').isBefore(dayjs().startOf('day'));

export const CreateApiKeyForm = ({
  onSuccess,
  onAccept,
  initialValues,
}: {
  initialValues?: CreateApiKeyFormSchema;
  onSuccess?: (data: TApiKeyCreateResponse) => void;
  onAccept?: () => void;
}) => {
  // The grant names the key it creates, so it is asked for once the engine wants it.
  const [reauthTarget, setReauthTarget] = useState('');
  const reauth = useReauthGrant(reauthTarget, 'api_key', 'create');
  const {
    data,
    mutate: generateApiKey,
    error,
    isPending,
    reset,
  } = useCreateApiKey({
    reauth: reauth.grant,
    onSuccess: (data) => {
      reauth.drop();
      onSuccess?.(data);
    },
  });

  const formValidation = useAntdZodResolver(createApiKeyFormSchema);

  const [form] = Form.useForm<CreateApiKeyFormSchema>();
  const { data: yourOrg, refetch: readYourOrg } = useFetchYourOrganisation();

  const handleAccept = useCallback(() => {
    form.resetFields();
    reset();
    onAccept?.();
  }, [form, reset, onAccept]);

  const handleOnFinish = ({
    org_choice,
    ...values
  }: CreateApiKeyFormSchema) => {
    // An empty name would make the key belong to no organisation.
    if (org_choice === 'own' && !yourOrg?.name) {
      if (!yourOrg) void readYourOrg();
      form.setFields([
        {
          name: 'org_choice',
          errors: [
            yourOrg
              ? 'No organisation is named as yours'
              : "Your organisation couldn't be read. Try again shortly.",
          ],
        },
      ]);
      return;
    }
    const expiry = expiryAtEndOfSelectedDay(values.expires_at);
    const body = {
      ...values,
      // A key bound to your organisation names it, unlike a root account.
      org: chosenOrg({
        choice: org_choice,
        org: values.org,
        ownOrg: yourOrg?.name ?? '',
      }),
      expires_at: expiry instanceof Date ? expiry.toISOString() : null,
    };
    setReauthTarget(values.name);
    // The engine asks for the password only when the change needs it.
    generateApiKey(body, {
      onError: (refusal) => {
        if (reauth.askIfRequired(refusal, () => generateApiKey(body))) {
          reset();
        }
      },
    });
  };

  return (
    <>
      {reauth.modal}
      {data && (
        <div className="flex flex-col gap-2">
          <Card
            classNames={{ body: 'flex flex-col gap-2' }}
            title={`API Key: ${data.name}`}
            size="small"
          >
            <p>
              <span className="font-medium">Description:</span>{' '}
              {data.description}
            </p>
            <p className="flex gap-2 items-center">
              <span className="font-medium">Groups:</span>{' '}
              {data.groups?.map((group) => (
                <Tag key={group}>{group}</Tag>
              ))}
            </p>

            <NotificationCard
              title="API key needs to be copied and stored securely"
              description="It should only be shared with trusted users and applications. You will not be able to retrieve it later."
              type="warning"
            />
            <ApiKeyHiddenCopy apiKey={data.full_key} />
          </Card>
          <Button className="ml-auto" type="primary" onClick={handleAccept}>
            I have copied the API key
          </Button>
        </div>
      )}
      {!data && (
        <Form
          form={form}
          disabled={isPending}
          onFinish={handleOnFinish}
          initialValues={{
            name: '',
            description: '',
            groups: [],
            ...initialValues,
            expires_at: undefined,
          }}
        >
          <Form.Item name="name" label="Name" rules={[formValidation]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="description"
            label="Description"
            rules={[formValidation]}
          >
            <Input.TextArea />
          </Form.Item>
          <Form.Item name="groups" label="Groups" rules={[formValidation]}>
            <AccountGroupSelect />
          </Form.Item>

          <OrgChoiceFormItem
            choices={KEY_ORG_CHOICES}
            noneLabel="No organisation: it runs no single-organisation view"
          />

          <Form.Item name="expires_at" label="Expires" rules={[formValidation]}>
            <DatePicker
              className="w-full!"
              disabledDate={disablePastExpiryDates}
              allowClear
              placeholder="Select expiry date"
            />
          </Form.Item>

          {error && <FormNotification text={error.message} type="error" />}

          <Form.Item className="flex justify-end">
            <Button type="primary" htmlType="submit" loading={isPending}>
              Generate
            </Button>
          </Form.Item>
        </Form>
      )}
    </>
  );
};
