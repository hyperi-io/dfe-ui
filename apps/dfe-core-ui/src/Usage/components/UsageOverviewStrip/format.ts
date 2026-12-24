import { formatBytes, formatDecimal } from '@/core/helpers/format.helpers';
import { TUsageMetric } from '@/Usage/hooks/useFetchUsageOverview/types';
import dayjs from 'dayjs';

/** A trickle keeps two figures, because one decimal place reads it as none at all. */
const formatRate = (value: number) =>
  value > 0 && value < 0.1
    ? value.toLocaleString('en-AU', { maximumSignificantDigits: 2 })
    : formatDecimal(value, 1);

/** A metric's value in the unit the engine counts it in. Bytes are one UTC day's total. */
export const formatUsageValue = (
  metric: Pick<TUsageMetric, 'unit'>,
  value: number,
) => {
  if (metric.unit === 'bytes') return `${formatBytes(value)}/day`;
  if (metric.unit === 'events/s') return `${formatRate(value)}/s`;
  return formatDecimal(value, 1);
};

export const formatUsageDay = (day: string) => dayjs(day).format('D MMM');
