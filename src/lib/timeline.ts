import { WorldCalendar, Clock } from '../types';
import {
  totalDaysInYear,
  getAbsoluteDay,
  getElapsedWorldHours,
  getCampaignStartDayOfYear,
  getDayPartForHour,
} from './calendar';
import { CLOCK_MAX } from './clock';

/** A clock event projected onto the world calendar. */
export type TimelineEvent = {
  clockId: string;
  clockTitle: string;
  part: number;
  title: string;
  text: string;
  unit: 'hour' | 'day';
  absoluteDay: number | null; // absolute day it fires on (null once already triggered)
  hour: number | null; // display hour of day for hour-based clocks
  dayPart: string | null; // stage of the day at that hour/season
  passed: boolean;
  partsAway: number; // parts until it fires (0 when already triggered)
  daysAway: number | null;
  hoursAway: number | null;
};

export type MonthGridCell = {
  day: number; // 0-based day of month
  absoluteDay: number;
  isToday: boolean;
};

export type MonthGrid = {
  year: number;
  month: number;
  monthName: string;
  weekdayNames: string[];
  dayCount: number;
  leadingBlanks: number;
  cells: MonthGridCell[];
};

export type WorldDateParts = {
  year: number;
  month: number;
  day: number; // 0-based
  dayOfMonth: number; // 1-based
  monthName: string;
  weekdayName: string;
  seasonIndex: number;
  seasonName: string;
  dayInYear: number;
};

const getMonthDefs = (cal: WorldCalendar | null) => (cal && cal.months && cal.months.length > 0 ? cal.months : []);
const monthDays = (m: any) => Math.max(1, Math.floor(m?.days) || 1);

/** Season index for a given 0-based day-of-year. */
const getSeasonIndexAtDayInYear = (cal: WorldCalendar | null, dayInYear: number): number => {
  const seasons = cal?.seasons || [];
  let acc = 0;
  let seasonIdx = 0;
  for (let i = 0; i < seasons.length; i++) {
    acc += Math.max(1, Math.floor(seasons[i].days) || 1);
    if (dayInYear < acc) return i;
    seasonIdx = i;
  }
  return seasonIdx;
};

/** Converts a world date (absolute year label, 0-based month, 0-based day-of-month) to an absolute day. */
export const getAbsoluteDayForDate = (cal: WorldCalendar | null, year: number, month: number, day: number): number => {
  if (!cal) return 0;
  const total = totalDaysInYear(cal);
  if (total <= 0) return 0;
  const months = getMonthDefs(cal);
  const startYear = cal.campaign_start?.year ?? 1;
  const m = Math.max(0, Math.min(month, Math.max(0, months.length - 1)));
  let dayOfYear = 0;
  for (let i = 0; i < m; i++) dayOfYear += monthDays(months[i]);
  dayOfYear += Math.max(0, Math.floor(day) || 0);
  return (year - startYear) * total + dayOfYear;
};

/** Inverse of getAbsoluteDayForDate: absolute day → world date. */
export const getDateFromAbsoluteDay = (
  cal: WorldCalendar | null,
  absoluteDay: number
): { year: number; month: number; day: number; dayInYear: number } => {
  const total = totalDaysInYear(cal);
  const months = getMonthDefs(cal);
  const startYear = cal?.campaign_start?.year ?? 1;
  const safeTotal = total > 0 ? total : 1;
  const year = startYear + Math.floor(absoluteDay / safeTotal);
  const dayInYear = ((absoluteDay % safeTotal) + safeTotal) % safeTotal;

  let acc = 0;
  let month = 0;
  for (let i = 0; i < months.length; i++) {
    const d = monthDays(months[i]);
    if (dayInYear < acc + d) {
      month = i;
      break;
    }
    acc += d;
    month = i;
  }
  const day = Math.min(Math.max(0, dayInYear - acc), Math.max(0, monthDays(months[month]) - 1));
  return { year, month, day, dayInYear };
};

/** Full descriptive parts of a world date for display. */
export const getDateParts = (cal: WorldCalendar | null, absoluteDay: number): WorldDateParts => {
  const { year, month, day, dayInYear } = getDateFromAbsoluteDay(cal, absoluteDay);
  const months = getMonthDefs(cal);
  const names = cal?.day_names || [];
  const seasonIndex = getSeasonIndexAtDayInYear(cal, dayInYear);
  return {
    year,
    month,
    day,
    dayOfMonth: day + 1,
    monthName: months[month]?.name || '',
    weekdayName: names.length > 0 ? names[((absoluteDay % names.length) + names.length) % names.length] : '',
    seasonIndex,
    seasonName: cal?.seasons?.[seasonIndex]?.name || '',
    dayInYear,
  };
};

/** Builds the day cells for one month, with weekday alignment from the campaign's day names. */
export const getMonthGrid = (cal: WorldCalendar | null, year: number, month: number): MonthGrid | null => {
  if (!cal) return null;
  const months = getMonthDefs(cal);
  if (months.length === 0) return null;
  const m = Math.max(0, Math.min(month, months.length - 1));
  const dayCount = monthDays(months[m]);
  const weekdayNames = cal.day_names || [];
  const cols = weekdayNames.length > 0 ? weekdayNames.length : 7;
  const firstAbs = getAbsoluteDayForDate(cal, year, m, 0);
  const leadingBlanks = ((firstAbs % cols) + cols) % cols;
  const todayAbs = getAbsoluteDay(cal);
  const cells: MonthGridCell[] = Array.from({ length: dayCount }, (_, d) => ({
    day: d,
    absoluteDay: firstAbs + d,
    isToday: firstAbs + d === todayAbs,
  }));
  return {
    year,
    month: m,
    monthName: months[m]?.name || 'Month',
    weekdayNames,
    dayCount,
    leadingBlanks,
    cells,
  };
};

/** Moves a (year, month) view by delta months, wrapping across year boundaries. */
export const addMonths = (
  cal: WorldCalendar | null,
  year: number,
  month: number,
  delta: number
): { year: number; month: number } => {
  const count = Math.max(1, getMonthDefs(cal).length);
  let y = year;
  let m = month + delta;
  while (m < 0) {
    m += count;
    y -= 1;
  }
  while (m >= count) {
    m -= count;
    y += 1;
  }
  return { year: Math.max(1, y), month: m };
};

/**
 * Projects every future (and already-triggered) clock event onto the calendar.
 * Future events are placed at the clock's last-synced position + parts remaining
 * (not the current calendar position), so the projection stays honest after
 * rewinds and before the next sync. Clocks that don't auto-track the calendar
 * are skipped.
 */
export const getTimelineEvents = (cal: WorldCalendar | null, clocks: Clock[]): TimelineEvent[] => {
  if (!cal) return [];
  const H = Math.max(1, cal.hours_per_day);
  const yearTotal = totalDaysInYear(cal);
  const startDayOfYear = getCampaignStartDayOfYear(cal);
  const todayAbs = getAbsoluteDay(cal);
  const currentWorldHours = getElapsedWorldHours(cal);
  const out: TimelineEvent[] = [];

  for (const clock of clocks) {
    const defs = clock.events || [];
    if (defs.length === 0) continue;
    if (!clock.auto_tracked) continue;

    const unit: 'hour' | 'day' = clock.unit === 'hour' ? 'hour' : 'day';
    const max = CLOCK_MAX(clock);
    const filled = Math.max(0, Math.min(max, clock.filled));
    const base = unit === 'hour'
      ? (clock.last_synced_hour ?? currentWorldHours)
      : (clock.last_synced_day ?? todayAbs);

    for (const ev of defs) {
      const passed = ev.at <= filled;
      const partsAway = passed ? 0 : Math.max(1, ev.at - filled);

      let absoluteDay: number | null = null;
      let hour: number | null = null;
      let dayPart: string | null = null;
      let daysAway: number | null = null;
      let hoursAway: number | null = null;

      if (!passed) {
        const position = base + partsAway;
        if (unit === 'hour') {
          absoluteDay = startDayOfYear + Math.floor(position / H);
          hour = ((position % H) + H) % H;
          daysAway = absoluteDay - todayAbs;
          hoursAway = position - currentWorldHours;
          const dayInYear = yearTotal > 0 ? ((absoluteDay % yearTotal) + yearTotal) % yearTotal : 0;
          const seasonIdx = getSeasonIndexAtDayInYear(cal, dayInYear);
          dayPart = getDayPartForHour(cal, hour, seasonIdx)?.name ?? null;
        } else {
          absoluteDay = position;
          daysAway = absoluteDay - todayAbs;
        }
      }

      out.push({
        clockId: clock.id,
        clockTitle: clock.title,
        part: ev.at,
        title: ev.title,
        text: ev.text,
        unit,
        absoluteDay,
        hour,
        dayPart,
        passed,
        partsAway,
        daysAway,
        hoursAway,
      });
    }
  }

  return out;
};
