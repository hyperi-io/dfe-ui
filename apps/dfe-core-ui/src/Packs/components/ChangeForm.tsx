import { Form } from '@/core/components/Form';
import { NotificationCard } from '@/core/components/NotificationCard';
import { OrganisationSelect } from '@/core/components/OrganisationSelect';
import { TagsBox } from '@/core/components/TagsBox';
import { PlanReport } from '@/Packs/components/PlanReport';
import { Refusal } from '@/Packs/components/Refusal';
import { useCanWritePacks } from '@/Packs/hooks/packs';
import { isUnanswered, usePlanPack, useWritePack } from '@/Packs/hooks/write';
import {
  packTitle,
  shownValue,
  type PackDetail,
  type PackParameter,
} from '@/Packs/utils/pack';
import {
  hasMoved,
  initialValues,
  installBody,
  updateBody,
  type PackValues,
} from '@/Packs/utils/params';
import { Button, Input, InputNumber, Select, type FormRule } from 'antd';
import { useState } from 'react';

const SECRET_WORDS =
  'Give a reference to where the secret is kept, such as vault:kv/name#key or env:NAME. Never type the secret itself.';

const WHOLE: FormRule = {
  validator: (_, value: unknown) =>
    value == null || Number.isInteger(value)
      ? Promise.resolve()
      : Promise.reject(new Error('Give a whole number')),
};

const field = ({ type }: PackParameter, orgs: string[]) => {
  switch (type) {
    case 'integer':
    case 'number':
      return <InputNumber className="w-full!" />;
    case 'boolean':
      return (
        <Select
          allowClear
          options={[
            { value: true, label: 'Yes' },
            { value: false, label: 'No' },
          ]}
        />
      );
    case 'list':
      return <TagsBox placeholder="Type a value and press Enter" />;
    case 'org':
      return (
        <Select
          allowClear
          options={orgs.map((org) => ({ value: org, label: org }))}
        />
      );
    default:
      return <Input />;
  }
};

const ParameterField = ({
  parameter,
  orgs,
}: {
  parameter: PackParameter;
  orgs: string[];
}) => {
  const { name, type, description, secret } = parameter;
  const fallback = parameter.default;
  const rules: FormRule[] = [
    ...(fallback == null
      ? [
          {
            required: true,
            whitespace: type === 'string',
            message: `Give ${name}`,
          },
        ]
      : []),
    ...(type === 'integer' ? [WHOLE] : []),
  ];

  return (
    <Form.Item
      name={['parameters', name]}
      label={name}
      rules={rules}
      extra={
        <>
          <div>{description}</div>
          {secret && <div>{SECRET_WORDS}</div>}
          {fallback != null && (
            <div>Leave empty for the default: {shownValue(fallback)}</div>
          )}
        </>
      }
    >
      {field(parameter, orgs)}
    </Form.Item>
  );
};

export const ChangeForm = ({
  pack,
  change,
  blocked,
  onClose,
}: {
  pack: PackDetail;
  change: 'install' | 'update';
  blocked: boolean;
  onClose: () => void;
}) => {
  // A later read must not move what counts as left alone.
  const [opened] = useState(pack);
  const [form] = Form.useForm<PackValues>();
  const orgs = Form.useWatch('orgs', form) ?? opened.orgs;
  const plan = usePlanPack(pack.name);
  const write = useWritePack(pack.name, packTitle(pack));
  const { canWrite, why } = useCanWritePacks();
  const verb = change === 'install' ? 'Install' : 'Update';
  const moved = hasMoved(opened, pack);

  const check = (values: PackValues) => {
    write.reset();
    plan.mutate({
      change,
      body:
        change === 'install'
          ? installBody(opened.parameters ?? [], values)
          : updateBody(opened, values),
    });
  };

  return (
    <Form<PackValues>
      form={form}
      initialValues={initialValues(opened)}
      disabled={write.isPending}
      onFinish={check}
      // A plan speaks for the values it was made from.
      onValuesChange={() => {
        plan.reset();
        write.reset();
      }}
    >
      <Form.Item
        name="orgs"
        label="Organisations"
        rules={[{ required: true, message: 'Pick an organisation' }]}
      >
        <OrganisationSelect mode="multiple" />
      </Form.Item>
      {(opened.parameters ?? []).map((parameter) => (
        <ParameterField
          key={parameter.name}
          parameter={parameter}
          orgs={orgs}
        />
      ))}
      {moved && (
        <NotificationCard
          type="warning"
          title="This pack has changed since you opened the form"
          description="Cancel and open the form again to start from its settings now."
        />
      )}
      <Refusal error={plan.error} />
      {plan.data && <PlanReport plan={plan.data} />}
      {/* An unanswered write is reported above the form, as an outcome. */}
      <Refusal
        error={write.error && !isUnanswered(write.error) ? write.error : null}
      />
      {!canWrite && <p className="m-0">{why}</p>}
      {!plan.data && (
        <p className="m-0">
          Check shows what would change. Nothing is written until you press{' '}
          {verb}.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          type={plan.data ? 'default' : 'primary'}
          htmlType="submit"
          loading={plan.isPending}
          disabled={!canWrite || moved || undefined}
        >
          Check
        </Button>
        <Button
          type={plan.data ? 'primary' : 'default'}
          loading={write.isPending}
          disabled={blocked || moved || write.isPending || !plan.data?.changed}
          onClick={() => {
            if (!plan.data) return;
            write.mutate(plan.variables, {
              onSuccess: onClose,
              // It may have been made, so only a fresh check may repeat it.
              onError: (error) => {
                if (isUnanswered(error)) plan.reset();
              },
            });
          }}
        >
          {verb}
        </Button>
      </div>
    </Form>
  );
};
