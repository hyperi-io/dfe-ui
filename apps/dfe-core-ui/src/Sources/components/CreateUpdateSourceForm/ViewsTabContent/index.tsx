import { CustomScrollbar } from '@/core/components/CustomScrollbar';
import { Form } from '@/core/components/Form';
import { Tooltip } from '@/core/components/Tooltip';
import { useSetComponentHeight } from '@/core/hooks/useSetComponentHeight';
import { describeFieldTarget, TFieldTarget } from '@/core/utils/fieldTarget';
import { cn } from '@/core/utils/style';
import { type CreateUpdateSourceFormData } from '@/Sources/components/CreateUpdateSourceForm';
import { IconPlus, IconTrash } from '@repo/dfe-icons';
import {
  Button,
  FormInstance,
  FormRule,
  Input,
  Select,
  type FormListFieldData,
  type InputProps,
  type SelectProps,
} from 'antd';
import {
  HIDDEN_STANDARD_OPTIONS,
  SIGMA_STANDARD,
  STANDARD_OPTIONS,
  standardLabel,
} from './constants';
import { FieldMapSelectCreate } from './FieldMapSelectCreate';

/** The tooltip wraps the rendered option only, so the option keeps its label as its accessible name. */
const renderStandardOption: SelectProps['optionRender'] = (option) =>
  option.data.disabled ? (
    <Tooltip destroyOnHidden title="Standard already selected" placement="left">
      {option.label}
    </Tooltip>
  ) : (
    option.label
  );

/** Holds a value with no control of its own, so a save returns it. */
const Held = () => null;

/** A column name to type, or a target set through the API, shown as it reads and kept as it is. */
const MappingValueInput = ({
  value,
  ...props
}: Omit<InputProps, 'value'> & { value?: string | TFieldTarget | null }) =>
  value && typeof value === 'object' ? (
    <Input
      {...props}
      readOnly
      title="Delete this mapping to replace it with a column name"
      value={describeFieldTarget(value)}
    />
  ) : (
    <Input {...props} placeholder="Enter value" value={value ?? undefined} />
  );

/** A view's standard picker, locked when the view already carries a standard no new view can pick. */
const StandardFormItem = ({
  name,
  restField,
  standard,
  options,
  formValidation,
  onStandardChange,
}: {
  name: FormListFieldData['name'];
  restField: Omit<FormListFieldData, 'key' | 'name'>;
  standard: string | null | undefined;
  options: SelectProps['options'];
  formValidation: FormRule;
  onStandardChange: (next: string) => void;
}) => {
  const hiddenStandard = HIDDEN_STANDARD_OPTIONS.find(
    (option) => option.value === standard,
  );
  return (
    <Form.Item
      {...restField}
      className="col-span-2"
      name={[name, 'standard']}
      label="Standard"
      rules={[formValidation]}
      extra={
        hiddenStandard &&
        `${hiddenStandard.label} is kept on this view but cannot be picked for a new one`
      }
    >
      <Select
        onChange={onStandardChange}
        options={hiddenStandard ? [hiddenStandard] : options}
        optionRender={renderStandardOption}
        disabled={!!hiddenStandard || undefined}
        // A new view starts empty; a stored view naming none follows the deployment.
        placeholder={
          standard === '' ? 'Select standard' : 'Deployment default standard'
        }
      />
    </Form.Item>
  );
};

export const ViewsTabContent = ({
  formValidation,
  form,
}: {
  formValidation: FormRule;
  form: FormInstance<CreateUpdateSourceFormData>;
}) => {
  const { componentHeight } = useSetComponentHeight({ offset: 280 });
  const watchViews = Form.useWatch('views', form);
  const selectedStandards = watchViews?.map((view) => view.standard);
  // A hidden standard counts only on a source that already carries a view for it.
  const hiddenInUse = HIDDEN_STANDARD_OPTIONS.filter((standard) =>
    selectedStandards?.includes(standard.value),
  ).length;
  const maxViews = STANDARD_OPTIONS.length + hiddenInUse;

  const standardsOptions = STANDARD_OPTIONS.map((standard) => ({
    label: standard.label,
    value: standard.value,
    disabled: selectedStandards?.includes(standard.value),
  }));

  // A field-map pin is `{standard}/{source}`, so it belongs to one standard only.
  const dropForeignPin = (view: number, standard: string) => {
    const path = ['views', view, 'field_map'] as const;
    const pin = form.getFieldValue([...path]) as string | null | undefined;
    if (pin && !pin.startsWith(`${standard}/`)) {
      form.setFieldValue([...path], undefined);
    }
  };

  return (
    <Form.List name="views">
      {(fields, { add, remove }) => (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2 items-center">
            <p className="text-sm text-foreground-muted dark:text-foreground-muted-dark">
              Configure the standards used to create the views. Each standard
              can be added once.
            </p>
            {fields.length >= maxViews ? (
              <Tooltip
                destroyOnHidden
                title={`Maximum of ${maxViews} views (one per standard)`}
              >
                <span className="ml-auto inline-block">
                  <Button htmlType="button" icon={<IconPlus />} disabled>
                    Add View
                  </Button>
                </span>
              </Tooltip>
            ) : (
              <Button
                htmlType="button"
                className="ml-auto"
                icon={<IconPlus />}
                onClick={() => add({ standard: '' })}
              >
                Add View
              </Button>
            )}
          </div>
          <CustomScrollbar height={componentHeight}>
            <ul className="flex flex-col gap-2">
              {fields.map(({ key, name, ...restField }) => {
                const standard = watchViews?.[name]?.standard;
                // The engine reads the logsource binding on Sigma views alone.
                const isSigma = standard === SIGMA_STANDARD;
                return (
                  <li
                    className={cn(
                      'border border-foreground/10 dark:border-dark-foreground/10 rounded-md p-4 ',
                      'relative grid grid-cols-2 gap-2 w-full',
                    )}
                    key={key}
                  >
                    <Button
                      className="absolute top-2 right-2 z-1"
                      aria-label={
                        standard
                          ? `Delete ${standardLabel(standard)} view`
                          : 'Delete view'
                      }
                      icon={<IconTrash />}
                      size="small"
                      shape="circle"
                      type="text"
                      htmlType="button"
                      onClick={() => remove(name)}
                    />
                    <StandardFormItem
                      name={name}
                      restField={restField}
                      standard={standard}
                      options={standardsOptions}
                      formValidation={formValidation}
                      onStandardChange={(next) => dropForeignPin(name, next)}
                    />
                    <Form.Item
                      {...restField}
                      className={cn(!isSigma && 'col-span-2')}
                      name={[name, 'field_map']}
                      label="Field Map"
                      rules={[formValidation]}
                    >
                      <FieldMapSelectCreate
                        source_name={form.getFieldValue('source')}
                        standard={standard ?? undefined}
                      />
                    </Form.Item>
                    {/* Hidden rather than unmounted, so a stored value is saved back unchanged and the save cuts no new version. */}
                    <Form.Item
                      {...restField}
                      name={[name, 'taxonomy']}
                      label="Taxonomy"
                      hidden={!isSigma}
                    >
                      <Input placeholder="Enter taxonomy" />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'category']}
                      label="Category"
                      hidden={!isSigma}
                    >
                      <Input placeholder="Enter category" />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'service']}
                      label="Service"
                      hidden={!isSigma}
                    >
                      <Input placeholder="Enter service" />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'rule_standard']}
                      noStyle
                    >
                      <Held />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'include_source_columns']}
                      noStyle
                    >
                      <Held />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'log_sources']}
                      noStyle
                    >
                      <Held />
                    </Form.Item>

                    <Form.List name={[name, 'custom_mappings']}>
                      {(fields, { add, remove }) => (
                        <div className="col-span-2 flex flex-col gap-2">
                          <div className="flex items-center gap-2 justify-between">
                            <p className="text-sm text-foreground-muted dark:text-foreground-muted-dark w-full">
                              Add custom mappings to the view
                            </p>
                            <Button
                              htmlType="button"
                              icon={<IconPlus />}
                              onClick={() => add({ key: '', value: '' })}
                            >
                              Add Custom Mapping
                            </Button>
                          </div>

                          {fields.map(({ key, name, ...restField }) => (
                            <div
                              className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 w-full mt-2"
                              key={key}
                            >
                              <Form.Item
                                {...restField}
                                name={[name, 'key']}
                                label="Key"
                                layout="horizontal"
                                rules={[formValidation]}
                              >
                                <Input placeholder="Enter key" />
                              </Form.Item>
                              <Form.Item
                                {...restField}
                                name={[name, 'value']}
                                label="Value"
                                layout="horizontal"
                                rules={[formValidation]}
                              >
                                <MappingValueInput />
                              </Form.Item>
                              <Button
                                htmlType="button"
                                aria-label="Delete custom mapping"
                                shape="circle"
                                icon={<IconTrash />}
                                onClick={() => remove(name)}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </Form.List>
                  </li>
                );
              })}
            </ul>
          </CustomScrollbar>
        </div>
      )}
    </Form.List>
  );
};
