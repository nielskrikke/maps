import { Clock, ClockEventDef, ClockEventTriggered, WorldCalendar } from '../types';
import { getAbsoluteDay, getElapsedWorldHours } from './calendar';

/** Maximum filled value before a clock completes. */
export const CLOCK_MAX = (clock: Clock): number => clock.segments * clock.clock_count;

/** The calendar position a clock's unit tracks (used to compute auto-advance deltas). */
export const getClockPosition = (calendar: WorldCalendar | null, clock: Clock): number => {
  if (!calendar) return 0;
  return (clock.unit || 'day') === 'hour' ? getElapsedWorldHours(calendar) : getAbsoluteDay(calendar);
};

/** Events whose `at` part falls strictly between the old and new filled values. */
export const triggerEventsForAdvance = (
  clock: Clock,
  fromFilled: number,
  toFilled: number
): ClockEventTriggered[] =>
  (clock.events || [])
    .filter(ev => ev.at > fromFilled && ev.at <= toFilled)
    .map(ev => ({
      clockId: clock.id,
      clockTitle: clock.title,
      part: ev.at,
      title: ev.title,
      text: ev.text,
    }));

/**
 * Advances a clock by `delta` parts (never below 0, never past its max) and
 * collects any events crossed on the way.
 */
export const advanceClock = (clock: Clock, delta: number): { clock: Clock; triggered: ClockEventTriggered[] } => {
  const max = CLOCK_MAX(clock);
  const oldFilled = clock.filled;
  const newFilled = Math.min(max, oldFilled + Math.max(0, Math.floor(delta) || 0));
  return {
    clock: { ...clock, filled: newFilled },
    triggered: triggerEventsForAdvance(clock, oldFilled, newFilled),
  };
};

/** Normalizes a clock's new fields (parses jsonb strings, applies defaults). */
export const normalizeClock = (clock: any): Clock => ({
  ...clock,
  unit: clock.unit === 'hour' ? 'hour' : 'day',
  events: (typeof clock.events === 'string' ? JSON.parse(clock.events || '[]') : (clock.events || [])) as ClockEventDef[],
  last_synced_day: clock.last_synced_day ?? 0,
  last_synced_hour: clock.last_synced_hour ?? 0,
  auto_tracked: !!clock.auto_tracked,
});
