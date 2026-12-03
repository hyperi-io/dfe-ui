/** How often to reread executions when the hunt's cron does not give a gap. */
export const EXECUTIONS_REFRESH_MS = 60_000;

const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;
/** Long enough for a 29 February to occur twice, so a leap-day cron still has a gap. */
const WINDOW_DAYS = 366 * 8;
const WINDOW_START = Date.UTC(2023, 0, 1);

const WEEKDAYS: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const MONTHS: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const FIELD_PART = /^(\*|\d+|[A-Za-z]{3})(?:-(\d+|[A-Za-z]{3}))?(?:\/(\d+))?$/;

type DayField = { any: true } | { any: false; values: number[] };

type Schedule = {
  /** Minute of the day for each fire, ascending. */
  minutesOfDay: number[];
  months: number[];
  dayOfMonth: DayField;
  dayOfWeek: DayField;
};

const tokenValue = (
  token: string,
  names?: Record<string, number>,
): number | null => {
  if (/^\d+$/.test(token)) return Number(token);
  return names?.[token.toUpperCase()] ?? null;
};

/** Values a cron field allows. Null when the field is not a list, range or step. */
const expandField = (
  field: string,
  min: number,
  max: number,
  names?: Record<string, number>,
): number[] | null => {
  const values = new Set<number>();
  for (const part of field.split(',')) {
    const match = FIELD_PART.exec(part.trim());
    if (!match) return null;
    const [, startRaw, endRaw, stepRaw] = match;
    const step = stepRaw === undefined ? 1 : Number(stepRaw);
    if (step < 1 || startRaw === undefined) return null;

    let start: number;
    let end: number;
    if (startRaw === '*') {
      if (endRaw !== undefined) return null;
      start = min;
      end = max;
    } else {
      const parsedStart = tokenValue(startRaw, names);
      if (parsedStart === null) return null;
      start = parsedStart;
      if (endRaw !== undefined) {
        const parsedEnd = tokenValue(endRaw, names);
        if (parsedEnd === null) return null;
        end = parsedEnd;
      } else {
        end = stepRaw === undefined ? parsedStart : max;
      }
    }
    if (start < min || end > max || start > end) return null;
    for (let value = start; value <= end; value += step) values.add(value);
  }
  if (values.size === 0) return null;
  return [...values].sort((left, right) => left - right);
};

const sundayIsZero = (values: number[]) =>
  [...new Set(values.map((day) => (day === 7 ? 0 : day)))].sort(
    (left, right) => left - right,
  );

/**
 * `*` is not a constraint. An explicit list is, and cron runs when either the
 * day-of-month or the day-of-week list matches if both are set.
 */
const parseDayField = (
  field: string,
  min: number,
  max: number,
  names?: Record<string, number>,
  normalize?: (values: number[]) => number[],
): DayField | null => {
  if (field.trim() === '*') return { any: true };
  const values = expandField(field, min, max, names);
  if (!values) return null;
  const normalized = normalize ? normalize(values) : values;
  return normalized.length > 0 ? { any: false, values: normalized } : null;
};

const minutesOfDay = (hours: number[], minutes: number[]) =>
  hours.flatMap((hour) => minutes.map((minute) => hour * 60 + minute));

const parseCron = (expression: string): Schedule | null => {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const [minuteField, hourField, domField, monthField, dowField] = fields;
  if (
    minuteField === undefined ||
    hourField === undefined ||
    domField === undefined ||
    monthField === undefined ||
    dowField === undefined
  ) {
    return null;
  }
  const minutes = expandField(minuteField, 0, 59);
  const hours = expandField(hourField, 0, 23);
  const months = expandField(monthField, 1, 12, MONTHS);
  const dayOfMonth = parseDayField(domField, 1, 31);
  const dayOfWeek = parseDayField(dowField, 0, 7, WEEKDAYS, sundayIsZero);
  if (!minutes || !hours || !months || !dayOfMonth || !dayOfWeek) return null;
  return {
    minutesOfDay: minutesOfDay(hours, minutes),
    months,
    dayOfMonth,
    dayOfWeek,
  };
};

const allDaysOfMonth = (field: DayField) =>
  !field.any && field.values.length === 31;

const allWeekdays = (field: DayField) =>
  !field.any && field.values.length === 7;

/** True when this schedule fires on every calendar day. */
const matchesEveryDay = (schedule: Schedule) => {
  if (schedule.months.length !== 12) return false;
  const { dayOfMonth: dom, dayOfWeek: dow } = schedule;
  if (dom.any && dow.any) return true;
  if (dom.any) return allWeekdays(dow);
  if (dow.any) return allDaysOfMonth(dom);
  // Both set: cron fires when either matches, so a full list is every day.
  return allDaysOfMonth(dom) || allWeekdays(dow);
};

/** Gap around a clock whose fires repeat every day, including the midnight wrap. */
const cycleGap = (minutes: number[]) => {
  const first = minutes[0];
  const last = minutes[minutes.length - 1];
  if (first === undefined || last === undefined)
    return Number.POSITIVE_INFINITY;
  let shortest = DAY_MINUTES - last + first;
  for (let index = 1; index < minutes.length; index++) {
    const current = minutes[index];
    const earlier = minutes[index - 1];
    if (current === undefined || earlier === undefined) continue;
    const gap = current - earlier;
    if (gap > 0 && gap < shortest) shortest = gap;
  }
  return shortest;
};

const dayMatches = (schedule: Schedule, date: Date) => {
  if (!schedule.months.includes(date.getUTCMonth() + 1)) return false;
  const domMatches =
    schedule.dayOfMonth.any ||
    schedule.dayOfMonth.values.includes(date.getUTCDate());
  const dowMatches =
    schedule.dayOfWeek.any ||
    schedule.dayOfWeek.values.includes(date.getUTCDay());
  if (schedule.dayOfMonth.any) return dowMatches;
  if (schedule.dayOfWeek.any) return domMatches;
  return domMatches || dowMatches;
};

const mergeMinutes = (lists: number[][]) => {
  const values = new Set<number>();
  for (const list of lists) {
    for (const minute of list) values.add(minute);
  }
  return [...values].sort((left, right) => left - right);
};

/**
 * Shortest wait between fires, in milliseconds.
 * A step does not always divide the clock, so the gap is the closest pair of
 * fires rather than the step itself. Null when nothing fires, or no expression
 * is a five-field cron.
 */
const shortestCronGapMs = (
  cron: string | string[] | null | undefined,
): number | null => {
  const expressions = Array.isArray(cron) ? cron : [cron ?? ''];
  const schedules = expressions.flatMap((expression) => {
    const schedule = parseCron(expression);
    return schedule ? [schedule] : [];
  });
  if (schedules.length === 0) return null;

  if (schedules.every(matchesEveryDay)) {
    const only = schedules.length === 1 ? schedules[0] : undefined;
    const minutes =
      only?.minutesOfDay ??
      mergeMinutes(schedules.map((schedule) => schedule.minutesOfDay));
    const gap = cycleGap(minutes);
    return Number.isFinite(gap) ? gap * MINUTE_MS : null;
  }

  let shortest = Number.POSITIVE_INFINITY;
  let previousDay = -1;
  let previousMinute = -1;

  for (let day = 0; day < WINDOW_DAYS; day++) {
    const date = new Date(WINDOW_START + day * DAY_MINUTES * MINUTE_MS);
    const firing = schedules
      .filter((schedule) => dayMatches(schedule, date))
      .map((schedule) => schedule.minutesOfDay);
    const only = firing.length === 1 ? firing[0] : undefined;
    const minutes = only ?? mergeMinutes(firing);
    const first = minutes[0];
    const last = minutes[minutes.length - 1];
    if (first === undefined || last === undefined) continue;

    if (previousDay >= 0) {
      const gap = (day - previousDay) * DAY_MINUTES + first - previousMinute;
      if (gap > 0 && gap < shortest) shortest = gap;
    }
    for (let index = 1; index < minutes.length; index++) {
      const current = minutes[index];
      const earlier = minutes[index - 1];
      if (current === undefined || earlier === undefined) continue;
      const gap = current - earlier;
      if (gap > 0 && gap < shortest) shortest = gap;
    }
    previousDay = day;
    previousMinute = last;
    if (shortest === 1) return MINUTE_MS;
  }

  return Number.isFinite(shortest) ? shortest * MINUTE_MS : null;
};

const refreshByCron = new Map<string, number>();

/** The hunt's shortest gap between fires, or a minute when the cron does not say. */
export const executionsRefreshMs = (
  cron: string | string[] | null | undefined,
) => {
  const key = Array.isArray(cron) ? cron.join('\0') : (cron ?? '');
  const cached = refreshByCron.get(key);
  if (cached !== undefined) return cached;
  const wait = shortestCronGapMs(cron) ?? EXECUTIONS_REFRESH_MS;
  refreshByCron.set(key, wait);
  return wait;
};
