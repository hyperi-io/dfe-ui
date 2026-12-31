import { SCHEMA_FIELD_TYPES } from '@/core/components/CreateSchemaForm/fieldType.constants';
import { describe, expect, test } from 'vitest';
import { rowSchema } from '@/core/validationSchemas/CreateSchemaForm/AddSchemaTable.schema';
import {
  metaSchemaDetailToCreateVersionFormInitialValues,
  transformFormDataToRequestBody,
} from './CreateSchemaVersionDrawer.helpers';

describe('metaSchemaDetailToCreateVersionFormInitialValues', () => {
  test('maps version metadata and columns into form defaults', () => {
    const result = metaSchemaDetailToCreateVersionFormInitialValues(
      {
        resource_type: 'custom',
        current: '1.0.0',
        selected: '1.0.0',
        path: 'aws/cloudtrail',
        versions: ['1.0.0'],
        version: {
          date: '2024-01-01',
          type: 'model',
          summary: 'CloudTrail schema',
        },
        items: [
          {
            name: 'event_id',
            type: 'String',
            _field_type: SCHEMA_FIELD_TYPES.BASE,
            attribute: ['event_id'],
            use_case: 'event_id',
            expr: 'event_id',
            comment: 'event_id',
            _matched_searchable: ['event_id'],
          },
        ],
        total_size: 1,
        next_page_token: null,
      },
      { path: 'aws', name: 'cloudtrail' },
    );

    expect(result.path).toBe('aws');
    expect(result.name).toBe('cloudtrail');
    expect(result.type).toBe('model');
    expect(result.description).toBe('CloudTrail schema');
    expect(result.uploadedColumns).toHaveLength(1);
    expect(result.uploadedColumns?.[0]).toMatchObject({
      name: 'event_id',
      type: 'String',
      _field_type: SCHEMA_FIELD_TYPES.BASE,
    });
    expect(result.uploadedColumns?.[0]?.id).toBeTruthy();
  });

  test('sends back the default, order and codec the form does not show', () => {
    const hidden = { default: "''", order: 0, codec: 'ZSTD(1)' };
    const initial = metaSchemaDetailToCreateVersionFormInitialValues(
      {
        resource_type: 'custom',
        current: '1.0.0',
        selected: '1.0.0',
        path: 'aws/cloudtrail',
        versions: ['1.0.0'],
        version: { date: '2024-01-01', type: 'model', summary: 'CloudTrail' },
        items: [
          {
            name: 'event_id',
            type: 'String',
            _field_type: SCHEMA_FIELD_TYPES.BASE,
            ...hidden,
          },
        ],
        total_size: 1,
        next_page_token: null,
      } as unknown as Parameters<
        typeof metaSchemaDetailToCreateVersionFormInitialValues
      >[0],
      { path: 'aws', name: 'cloudtrail' },
    );
    const uploadedColumns = initial.uploadedColumns?.map((row) =>
      rowSchema.parse(row),
    );

    const { columns } = transformFormDataToRequestBody({
      ...initial,
      uploadedColumns,
    } as Parameters<typeof transformFormDataToRequestBody>[0]);

    expect(columns[0]).toMatchObject({ name: 'event_id', ...hidden });
  });
});
