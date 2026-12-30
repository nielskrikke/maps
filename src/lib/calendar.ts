import { WorldCalendar, SeasonDef, MonthDef, DayPartDef, CampaignStart } from '../types';

/**
 * Default world calendar used as a starting point when a DM first builds
 * their campaign calendar (4 seasons of 90 days, 12 months of 30 days,
 * 7 weekday names, 24 hours, five stages of the day).
 */
export const DEFAULT_CALENDAR: WorldCalendar = {
  id: '',
  seasons: [
    { name: 'Spring', days: 90 },
    { name: 'Summer', days: 90 },
    { name: 'Autumn', days: 90 },
    { name: 'Winter', days: 90 },
  ],
  months: [
    { name: 'Bloom', days: 30 },
    { name: 'Thaw', days: 30 },
    { name: 'Rain', days: 30 },
    { name: 'Sun', days: 30 },
    { name: 'Ember', days: 30 },
    { name: 'Drought', days: 30 },
    { name: 'Harvest', days: 30 },
    { name: 'Gale', days: 30 },
    { name: 'Fall', days: 30 },
    { name: 'Frost', days: 30 },
    { name: 'Snow', days: 30 },
    { name: 'Deepwinter', days: 30 },
  ],
  day_names: ['Moonday', 'Tarsday', 'Wheday', 'Thorsday', 'Fryday', 'Saturnday', 'Sunday'],
  day_parts: [
    { name: 'Dawn', start_hours: [6, 6, 6, 6] },
    { name: 'Morn', start_hours: [9, 9, 9, 9] },
    { name: 'Noon', start_hours: [12, 12, 12, 12] },
    { name: 'Dusk', start_hours: [18, 18, 18, 18] },
    { name: 'Night', start_hours: [21, 21, 21, 21] },
  ],
  hours_per_day: 24,
  campaign_start: { year: 1, month: 0, day: 0, hour: 0 },
  current_hour: 0,
  current_day: 0,
};

export const DEFAULT_MONTHS: MonthDef[] = DEFAULT_CALENDAR.months.map(m => ({ ...m }));

const DEFAULT_PART_NAMES = ['Dawn', 'Morn', 'Noon', 'Dusk', 'Night'];
const DEFAULT_PART_FRACTIONS = [0.25, 0.375, 0.5, 0.75, 0.875];

/** Builds the five default day parts with start hours scaled to a custom day length. */
export const getDefaultDayParts = (hoursPerDay: number, seasonCount: number): DayPartDef[] =>
  DEFAULT_PART_NAMES.map((name, i) => {
    const start = Math.max(0, Math.min(hoursPerDay - 1, Math.round(hoursPerDay * DEFAULT_PART_FRACTIONS[i])));
    return { name, start_hours: Array.from({ length: seasonCount }, () => start) };
  });

/**
 * Ensures day parts match the season count: pads missing per-season hours,
 * trims extras, and clamps every hour into the day's bounds.
 */
export const normalizeDayParts = (
  dayParts: DayPartDef[] | null | undefined,
  seasonCount: number,
  hoursPerDay: number
): DayPartDef[] => {
  const fallback = getDefaultDayParts(hoursPerDay, seasonCount);
  const parts = Array.isArray(dayParts) && dayParts.length > 0 ? dayParts : fallback;

  return parts.map((part, pIdx) => {
    const name = (part.name || '').trim() || `Part ${pIdx + 1}`;
    const fallbackHours = fallback[pIdx]?.start_hours || [];
    const start_hours = Array.from({ length: seasonCount }, (_, sIdx) => {
      const raw = part.start_hours?.[sIdx];
      const val =
        typeof raw === 'number' && isFinite(raw)
          ? Math.floor(raw)
          : (fallbackHours[sIdx] ?? Math.round(hoursPerDay * 0.5));
      return Math.max(0, Math.min(hoursPerDay - 1, val));
    });
    return { name, start_hours };
  });
};

/**
 * Normalizes month definitions and aligns their total length to the year's
 * season total (the source of truth) by adjusting the last month's day count.
 */
export const normalizeMonths = (months: MonthDef[] | null | undefined, targetTotal: number): MonthDef[] => {
  const list = Array.isArray(months) && months.length > 0
    ? months.map(m => ({
        name: (m.name || '').trim() || 'Month',
        days: Math.max(1, Math.floor(m.days) || 1),
      }))
    : DEFAULT_MONTHS.map(m => ({ ...m }));

  if (targetTotal > 0) {
    const current = list.reduce((sum, m) => sum + m.days, 0);
    const diff = targetTotal - current;
    if (diff !== 0) {
      const last = list.length - 1;
      list[last] = { ...list[last], days: Math.max(1, list[last].days + diff) };
    }
  }
  return list;
};

/** Total number of days in one full year (all seasons combined). */
export const totalDaysInYear = (cal: WorldCalendar | null): number =>
  (cal?.seasons || []).reduce((sum, s) => sum + Math.max(0, Math.floor(s.days) || 0), 0);

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** 0-based day-of-year (within the start year) that the campaign began on. */
export const getCampaignStartDayOfYear = (cal: WorldCalendar | null): number => {
  if (!cal) return 0;
  const start: CampaignStart = cal.campaign_start || { year: 1, month: 0, day: 0, hour: 0 };
  const months = cal.months && cal.months.length > 0 ? cal.months : DEFAULT_MONTHS;
  const monthIdx = clamp(Math.floor(start.month) || 0, 0, months.length - 1);
  let dayOfYear = 0;
  for (let i = 0; i < monthIdx; i++) dayOfYear += Math.max(1, Math.floor(months[i].days) || 1);
  dayOfYear += Math.max(0, Math.floor(start.day) || 0);
  return dayOfYear;
};

/** Total campaign hours elapsed (current_day × hours + current_hour). */
export const getElapsedHours = (cal: WorldCalendar | null): number => {
  if (!cal) return 0;
  const H = Math.max(1, cal.hours_per_day);
  return Math.max(0, cal.current_day) * H + clamp(cal.current_hour, 0, H - 1);
};

/** Total world hours elapsed since the campaign start hour (monotonic-ish counter). */
export const getElapsedWorldHours = (cal: WorldCalendar | null): number => {
  if (!cal) return 0;
  const H = Math.max(1, cal.hours_per_day);
  const startHour = clamp(cal.campaign_start?.hour ?? 0, 0, H - 1);
  return startHour + getElapsedHours(cal);
};

/** The hour of day currently displayed (campaign start hour + elapsed hours, wrapped). */
export const getDisplayHour = (cal: WorldCalendar | null): number => {
  if (!cal) return 0;
  const H = Math.max(1, cal.hours_per_day);
  const startHour = clamp(cal.campaign_start?.hour ?? 0, 0, H - 1);
  return (startHour + getElapsedHours(cal)) % H;
};

/** Absolute day index (campaign start day + full days elapsed). */
export const getAbsoluteDay = (cal: WorldCalendar | null): number => {
  if (!cal) return 0;
  const H = Math.max(1, cal.hours_per_day);
  const startHour = clamp(cal.campaign_start?.hour ?? 0, 0, H - 1);
  return getCampaignStartDayOfYear(cal) + Math.floor((startHour + getElapsedHours(cal)) / H);
};

/** 0-based day within the current year (wraps across years). */
export const getDayInYear = (cal: WorldCalendar | null): number => {
  const total = totalDaysInYear(cal);
  if (total <= 0) return 0;
  return ((getAbsoluteDay(cal) % total) + total) % total;
};

/** 1-based absolute campaign year number. */
export const getYearNumber = (cal: WorldCalendar | null): number => {
  const total = totalDaysInYear(cal);
  const startYear = Math.max(1, cal?.campaign_start?.year ?? 1);
  if (total <= 0) return startYear;
  return startYear + Math.floor(getAbsoluteDay(cal) / total);
};

/** Index of the current season within cal.seasons (wraps across years). */
export const getSeasonIndex = (cal: WorldCalendar | null): number => {
  if (!cal || cal.seasons.length === 0) return 0;
  const dayInYear = getDayInYear(cal);
  let acc = 0;
  for (let i = 0; i < cal.seasons.length; i++) {
    acc += Math.max(1, Math.floor(cal.seasons[i].days) || 1);
    if (dayInYear < acc) return i;
  }
  return cal.seasons.length - 1;
};

/** 1-based day number within the current season. */
export const getDayOfSeason = (cal: WorldCalendar | null): number => {
  if (!cal || cal.seasons.length === 0) return 1;
  const dayInYear = getDayInYear(cal);
  const seasonIdx = getSeasonIndex(cal);
  let acc = 0;
  for (let i = 0; i < seasonIdx; i++) acc += Math.max(1, Math.floor(cal.seasons[i].days) || 1);
  return dayInYear - acc + 1;
};

/** Index of the current month within cal.months (wraps across years). */
export const getMonthIndex = (cal: WorldCalendar | null): number => {
  const months = cal && cal.months && cal.months.length > 0 ? cal.months : DEFAULT_MONTHS;
  if (months.length === 0) return 0;
  const dayInYear = getDayInYear(cal);
  let acc = 0;
  for (let i = 0; i < months.length; i++) {
    acc += Math.max(1, Math.floor(months[i].days) || 1);
    if (dayInYear < acc) return i;
  }
  return months.length - 1;
};

/** 1-based day number within the current month. */
export const getDayOfMonth = (cal: WorldCalendar | null): number => {
  const months = cal && cal.months && cal.months.length > 0 ? cal.months : DEFAULT_MONTHS;
  if (months.length === 0) return 1;
  const dayInYear = getDayInYear(cal);
  const monthIdx = getMonthIndex(cal);
  let acc = 0;
  for (let i = 0; i < monthIdx; i++) acc += Math.max(1, Math.floor(months[i].days) || 1);
  return dayInYear - acc + 1;
};

/** Name of the current month. */
export const getMonthName = (cal: WorldCalendar | null): string => {
  const months = cal && cal.months && cal.months.length > 0 ? cal.months : DEFAULT_MONTHS;
  return months[getMonthIndex(cal)]?.name || '';
};

/** Weekday name for the current absolute day (cycles through day_names). */
export const getWeekdayName = (cal: WorldCalendar | null): string => {
  const names = cal?.day_names || [];
  if (names.length === 0) return '';
  return names[((getAbsoluteDay(cal) % names.length) + names.length) % names.length];
};

/**
 * Human-readable time string. Uses 24h "HH:00" notation when the world has
 * 24 hours in a day, otherwise falls back to "Hour X of Y".
 */
export const formatTime = (cal: WorldCalendar | null): string => {
  if (!cal) return '';
  const h = getDisplayHour(cal);
  if (cal.hours_per_day === 24) return `${String(h).padStart(2, '0')}:00`;
  return `Hour ${h + 1} of ${cal.hours_per_day}`;
};

/**
 * The day part in effect at a given hour (0-based) and season index. A part
 * spans from its start hour to the next part's start hour; the last part wraps
 * around to the first part of the following day (so pre-dawn hours belong to
 * the final part).
 */
export const getDayPartForHour = (cal: WorldCalendar | null, hour: number, seasonIdx = 0): DayPartDef | null => {
  if (!cal) return null;
  const parts = cal.day_parts || [];
  if (parts.length === 0) return null;
  const h = Math.max(0, Math.min(Math.max(0, cal.hours_per_day - 1), hour));

  let current: DayPartDef | null = null;
  let currentStart = -1;
  let latest: DayPartDef = parts[0];
  let latestStart = -1;

  for (const part of parts) {
    const start = Math.max(0, Math.min(cal.hours_per_day - 1, part.start_hours?.[seasonIdx] ?? 0));
    if (start > latestStart) {
      latestStart = start;
      latest = part;
    }
    if (start <= h && start >= currentStart) {
      currentStart = start;
      current = part;
    }
  }

  return current ?? latest;
};

/**
 * The day part currently in effect (e.g. "Dawn"), using the current display
 * hour and the current season's start hours.
 */
export const getCurrentDayPart = (cal: WorldCalendar | null, seasonIdx?: number): DayPartDef | null => {
  if (!cal) return null;
  return getDayPartForHour(cal, getDisplayHour(cal), seasonIdx ?? getSeasonIndex(cal));
};

/** Advance one hour; rolls over to the next day when passing midnight. */
export const advanceHour = (cal: WorldCalendar): WorldCalendar => {
  if (!cal) return cal;
  const H = Math.max(1, cal.hours_per_day);
  const elapsed = getElapsedHours(cal) + 1;
  return { ...cal, current_day: Math.floor(elapsed / H), current_hour: elapsed % H };
};

/** Rewind one hour; clamps at the campaign start (never before it). */
export const rewindHour = (cal: WorldCalendar): WorldCalendar => {
  if (!cal) return cal;
  const H = Math.max(1, cal.hours_per_day);
  const elapsed = Math.max(0, getElapsedHours(cal) - 1);
  return { ...cal, current_day: Math.floor(elapsed / H), current_hour: elapsed % H };
};

/** Advance one full day. */
export const advanceDay = (cal: WorldCalendar): WorldCalendar =>
  cal ? { ...cal, current_day: cal.current_day + 1 } : cal;

/** Rewind one full day (never below the campaign start). */
export const rewindDay = (cal: WorldCalendar): WorldCalendar =>
  cal ? { ...cal, current_day: Math.max(0, cal.current_day - 1) } : cal;

/**
 * Clamps/validates calendar values before persisting: guarantees at least one
 * season, month and weekday name, sane durations, aligned day parts and months,
 * an in-bounds current hour, and a valid campaign start date.
 */
export const sanitizeCalendar = (cal: WorldCalendar): WorldCalendar => {
  const seasons: SeasonDef[] =
    cal.seasons && cal.seasons.length > 0
      ? cal.seasons.map(s => ({
          name: (s.name || '').trim() || 'Season',
          days: Math.max(1, Math.floor(s.days) || 1),
        }))
      : [{ name: 'Spring', days: 90 }];

  const yearTotal = seasons.reduce((sum, s) => sum + s.days, 0);
  const months = normalizeMonths(cal.months, yearTotal);

  const day_names = (cal.day_names || [])
    .map(n => (n || '').trim())
    .filter(Boolean);

  const hoursPerDay = Math.max(1, Math.floor(cal.hours_per_day) || 1);

  const start = cal.campaign_start || { year: 1, month: 0, day: 0, hour: 0 };
  const startMonth = clamp(Math.floor(start.month) || 0, 0, months.length - 1);
  const startDayOfMonth = Math.max(1, Math.floor(months[startMonth]?.days) || 1);
  const campaign_start: CampaignStart = {
    year: Math.max(1, Math.floor(start.year) || 1),
    month: startMonth,
    day: clamp(Math.floor(start.day) || 0, 0, startDayOfMonth - 1),
    hour: clamp(Math.floor(start.hour) || 0, 0, hoursPerDay - 1),
  };

  return {
    ...cal,
    seasons,
    months,
    day_names: day_names.length > 0 ? day_names : ['Moonday'],
    day_parts: normalizeDayParts(cal.day_parts, seasons.length, hoursPerDay),
    campaign_start,
    hours_per_day: hoursPerDay,
    current_hour: clamp(Math.floor(cal.current_hour) || 0, 0, hoursPerDay - 1),
    current_day: Math.max(0, Math.floor(cal.current_day) || 0),
  };
};
