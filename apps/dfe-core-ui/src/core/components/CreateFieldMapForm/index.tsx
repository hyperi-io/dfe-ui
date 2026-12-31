import { ApiErrorNotification } from '@/core/components/ApiErrorNotification';
import { FieldMapSelect } from '@/core/components/FieldMapSelect';
import { Form } from '@/core/components/Form';
import { SourceSelect } from '@/core/components/SourceSelect';
import { useAntdZodResolver } from '@/core/utils/zod/useAntdZodResolver';
import { FIELD_MAP_STANDARD_VALIDATOR } from '@/core/validationSchemas/utils';
import { Button, FormProps, Input } from 'antd';
import { useEffect } from 'react';
import z from 'zod';
import { MappingBuilder } from './MappingBuilder';

/* import-scope-drift-disable - (exported for tests) */
export const formSchema = z.object({
  standard: z
    .string({ message: 'Standard is required' })
    .min(1, { message: 'Standard is required' })
    .refine((v) => FIELD_MAP_STANDARD_VALIDATOR.regex.test(v), {
      message: FIELD_MAP_STANDARD_VALIDATOR.message('Standard'),
    }),
  source: z.string().nullable().optional(),
  version: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  inherits: z.string().nullable().optional(),
  // Each pair is the engine's standard_field -> source column, in that order.
  mappings: z
    .array(
      z.tuple([
        z.string().min(1, { message: 'Standard field is required' }),
        z.string().min(1, { message: 'Source field is required' }),
      ]),
    )
    // The engine keys the map by standard field, so a repeat would replace the earlier pair.
    .superRefine((mappings, context) => {
      mappings.forEach(([standard], row) => {
        const first = mappings.findIndex(([other]) => other === standard);
        if (standard && first < row) {
          context.addIssue({
            code: 'custom',
            path: [row, 0],
            message: `Standard field is already mapped in row ${first + 1}`,
          });
        }
      });
    }),
});
/* import-scope-drift-enable */

export type CreateFieldMapFormData = z.infer<typeof formSchema>;

type CreateFieldMapFormProps = FormProps<CreateFieldMapFormData> & {
  onFinish: (values: CreateFieldMapFormData) => void;
  isPending: boolean;
  error: Error | null;
  resetFormFields?: boolean;
  buttonLabel?: string;
  hasReset?: boolean;
  disabledFields?: {
    standard?: boolean;
    source?: boolean;
  };
};

export const CreateFieldMapForm = ({
  initialValues,
  onFinish,
  isPending = false,
  error,
  resetFormFields,
  buttonLabel = 'Save',
  hasReset = false,
  disabledFields,
  ...props
}: CreateFieldMapFormProps) => {
  const [form] = Form.useForm<CreateFieldMapFormData>();
  const formValidation = useAntdZodResolver<CreateFieldMapFormData>(formSchema);

  useEffect(() => {
    if (resetFormFields) {
      form.resetFields();
    }
  }, [resetFormFields, form]);

  return (
    <Form
      form={form}
      // Prefixes the field ids, which collide with the source form's when opened from its Views tab.
      name="field-map"
      onFinish={onFinish}
      scrollToFirstError
      initialValues={{
        mappings: [['', '']],
        ...initialValues,
      }}
      layout="vertical"
      disabled={isPending}
      {...props}
    >
      <Form.Item name="standard" label="Standard Name" rules={[formValidation]}>
        <Input
          placeholder="Enter standard"
          disabled={isPending || disabledFields?.standard}
        />
      </Form.Item>
      <Form.Item name="source" label="Source" rules={[formValidation]}>
        <SourceSelect
          placeholder="Select source"
          allowClear
          disabled={isPending || disabledFields?.source}
        />
      </Form.Item>
      <Form.Item
        name="description"
        label="Description"
        rules={[formValidation]}
      >
        <Input.TextArea placeholder="Enter description" />
      </Form.Item>
      <Form.Item name="inherits" label="Inherits" rules={[formValidation]}>
        <FieldMapSelect placeholder="Select base field map" allowClear />
      </Form.Item>

      <MappingBuilder formValidation={formValidation} />

      {error && (
        <Form.Item>
          <ApiErrorNotification error={error} />
        </Form.Item>
      )}

      <Form.Item className="flex justify-end">
        {hasReset && (
          <Button className="mr-2" type="default" htmlType="reset">
            Reset Form
          </Button>
        )}
        <Button
          loading={isPending}
          disabled={isPending}
          type="primary"
          htmlType="submit"
        >
          {buttonLabel}
        </Button>
      </Form.Item>
    </Form>
  );
};
