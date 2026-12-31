import { Form } from '@/core/components/Form';
import { TransportSelect } from '@/core/components/TransportSelect';
import { useFetchReservedSourceNames } from '@/core/hooks/useFetchReservedSourceNames';
import { reservedSourceNameRule } from '@/core/validationSchemas/source.validation';
import {
  CreateUpdateSourceFormData,
  type DisabledFields,
} from '@/Sources/components/CreateUpdateSourceForm';
import { OriginFormSection } from '@/Sources/components/CreateUpdateSourceForm/SourceDetailsTabContent/OriginFormSection';
import { FormInstance, FormRule, Input, Switch } from 'antd';

export const SourceDetailsTabContent = ({
  formValidation,
  disabledFields,
  form,
}: {
  formValidation: FormRule;
  disabledFields?: DisabledFields;
  form: FormInstance<CreateUpdateSourceFormData>;
}) => {
  // A source that already exists keeps its name, so only a new name is checked.
  const { data: reservedNames } = useFetchReservedSourceNames({
    enabled: !disabledFields?.source,
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-x-2">
        <Form.Item
          className="w-full"
          name="source"
          label="Source Name"
          // Stops at the format rule, so a name the engine could never take
          // is not also called reserved.
          validateFirst
          rules={[
            formValidation,
            // A cached list outlives the form that read it, so this stays off for a fixed name.
            ...(disabledFields?.source
              ? []
              : [reservedSourceNameRule(reservedNames)]),
          ]}
        >
          <Input
            placeholder="Enter source"
            disabled={!!disabledFields?.source || undefined}
          />
        </Form.Item>
        <Form.Item name="enabled" label="Enabled" rules={[formValidation]}>
          <Switch />
        </Form.Item>
      </div>

      <Form.Item
        name="display_name"
        label="Display Name"
        rules={[formValidation]}
      >
        <Input placeholder="Enter display name" />
      </Form.Item>

      <Form.Item
        name="description"
        label="Description"
        rules={[formValidation]}
      >
        <Input.TextArea placeholder="Enter description" />
      </Form.Item>

      <div className="flex gap-x-2">
        <Form.Item
          className="w-full min-w-0"
          name="transport"
          label="Transport"
          // The effective transport and the reason a choice was refused are on
          // the source's Flow, which resolves both against the deployment.
          extra="Leave inherited to follow the deployment default."
          rules={[formValidation]}
          // A cleared choice is sent as null, since a body without it keeps the old one.
          normalize={(value) => value ?? null}
        >
          <TransportSelect />
        </Form.Item>
        <Form.Item
          name="archive"
          label="Archive"
          extra="Needs the bus."
          rules={[formValidation]}
        >
          <Switch />
        </Form.Item>
      </div>

      <OriginFormSection
        formValidation={formValidation}
        form={form}
        className="mt-2"
        disabledFields={disabledFields}
      />
    </div>
  );
};
