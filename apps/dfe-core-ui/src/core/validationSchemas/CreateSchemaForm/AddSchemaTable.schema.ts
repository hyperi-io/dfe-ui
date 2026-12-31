import z from 'zod';
import { columnNameValidator } from './utils';

export const rowSchema = z.object({
  _field_type: z.string(),
  name: columnNameValidator,
  type: z.string().min(1, { message: 'Type is required' }),
  ch_override: z.string().optional(),
  attribute: z.array(z.string()).optional(),
  /** The values are the API's own, fixed by its schema. */
  cardinality: z.enum(['low', 'high', 'unknown']).optional(),
  use_case: z.string().optional(),
  expr: z.string().optional(),
  comment: z.string().optional(),
  /** The form shows none of these three. A new version sends them back. */
  default: z.string().optional(),
  order: z.number().optional(),
  codec: z.string().optional(),
  /** Used for form control of uploaded schema */
  id: z.string(),
});

export type RowFormSchema = z.infer<typeof rowSchema>;
