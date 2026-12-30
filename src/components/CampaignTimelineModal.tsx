import React, { useEffect, useMemo, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { WorldCalendar } from '../types';
import { Modal } from './Modals';
import { Icon } from './Icons';
import { cn } from '../lib/utils';
import { getCurrentDayPart, formatTime, getMonthName, getDayOfMonth, getSeasonIndex, getWeekdayName, getYearNumber, getAbsoluteDay } from '../lib/calendar';
import {
    addMonths,
    getDateFromAbsoluteDay,
    getDateParts,
    getMonthGrid,
    getTimelineEvents,
    TimelineEvent,
} from '../lib/timeline';

interface CampaignTimelineModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const formatHourLabel = (cal: WorldCalendar, hour: number | null): string => {
    if (hour == null) return '';
    if (cal.hours_per_day === 24) return `${String(hour).padStart(2, '0')}:00`;
    return `Hour ${hour + 1} of ${cal.hours_per_day}`;
};

const sortEvents = (a: TimelineEvent, b: TimelineEvent) => {
    const da = a.absoluteDay ?? Number.MAX_SAFE_INTEGER;
    const db = b.absoluteDay ?? Number.MAX_SAFE_INTEGER;
    if (da !== db) return da - db;
    const ha = a.hour ?? -1;
    const hb = b.hour ?? -1;
    if (ha !== hb) return ha - hb;
    return a.title.localeCompare(b.title);
};

const relativeLabel = (ev: TimelineEvent): string => {
    if (ev.passed) return 'triggered';
    if (ev.unit === 'hour') {
        const h = ev.hoursAway ?? 0;
        if (h <= 0) return 'imminent';
        return h === 1 ? 'in 1 hour' : `in ${h} hours`;
    }
    const d = ev.daysAway ?? 0;
    if (d <= 0) return 'imminent';
    return d === 1 ? 'in 1 day' : `in ${d} days`;
};

/** DM-only overview: clock events projected onto the campaign calendar. */
export const CampaignTimelineModal: React.FC<CampaignTimelineModalProps> = ({ isOpen, onClose }) => {
    const { calendar, clocks } = useAppContext();

    const todayAbs = calendar ? getAbsoluteDay(calendar) : 0;
    const today = calendar ? getDateFromAbsoluteDay(calendar, todayAbs) : null;
    const todayYear = today?.year ?? 1;
    const todayMonth = today?.month ?? 0;

    const [viewYear, setViewYear] = useState(todayYear);
    const [viewMonth, setViewMonth] = useState(todayMonth);
    const [selectedDay, setSelectedDay] = useState<number | null>(null);

    // Always open on the current month
    useEffect(() => {
        if (isOpen && calendar) {
            setViewYear(todayYear);
            setViewMonth(todayMonth);
            setSelectedDay(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, todayYear, todayMonth, calendar?.id]);

    const grid = useMemo(
        () => (calendar ? getMonthGrid(calendar, viewYear, viewMonth) : null),
        [calendar, viewYear, viewMonth]
    );

    const allEvents = useMemo(() => getTimelineEvents(calendar, clocks), [calendar, clocks]);

    const monthEvents = useMemo(() => {
        if (!grid || grid.cells.length === 0) return [];
        const first = grid.cells[0].absoluteDay;
        const last = grid.cells[grid.cells.length - 1].absoluteDay;
        return allEvents
            .filter(ev => ev.absoluteDay != null && ev.absoluteDay >= first && ev.absoluteDay <= last)
            .sort(sortEvents);
    }, [allEvents, grid]);

    const eventsByDay = useMemo(() => {
        const map = new Map<number, TimelineEvent[]>();
        for (const ev of monthEvents) {
            if (ev.absoluteDay == null) continue;
            const list = map.get(ev.absoluteDay) || [];
            list.push(ev);
            map.set(ev.absoluteDay, list);
        }
        return map;
    }, [monthEvents]);

    const agendaGroups = useMemo(() => {
        if (!calendar || !grid) return [];
        const map = new Map<number, TimelineEvent[]>();
        for (const ev of monthEvents) {
            if (ev.absoluteDay == null) continue;
            if (selectedDay != null) {
                const day = getDateFromAbsoluteDay(calendar, ev.absoluteDay).day;
                if (day !== selectedDay) continue;
            }
            const list = map.get(ev.absoluteDay) || [];
            list.push(ev);
            map.set(ev.absoluteDay, list);
        }
        return Array.from(map.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([absoluteDay, events]) => ({ absoluteDay, events }));
    }, [calendar, grid, monthEvents, selectedDay]);

    const upcoming = useMemo(() => allEvents.filter(ev => !ev.passed).sort(sortEvents).slice(0, 5), [allEvents]);
    const triggered = useMemo(() => allEvents.filter(ev => ev.passed), [allEvents]);
    const manualClocks = clocks.filter(c => !c.auto_tracked && (c.events || []).length > 0);

    const moveMonth = (delta: number) => {
        const next = addMonths(calendar, viewYear, viewMonth, delta);
        setViewYear(next.year);
        setViewMonth(next.month);
        setSelectedDay(null);
    };

    const goToday = () => {
        setViewYear(todayYear);
        setViewMonth(todayMonth);
        setSelectedDay(null);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Campaign Timeline" maxWidthClass="max-w-5xl">
            {!calendar || !grid || !today ? (
                <div className="py-16 text-center">
                    <Icon name="calendar" className="w-12 h-12 opacity-10 mx-auto mb-3" />
                    <p className="text-sm text-dnd-text/40 italic">Set up the World Calendar first — clock events will then be plotted here.</p>
                </div>
            ) : (
                <div className="space-y-5">
                    {/* Current state */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="font-serif font-bold text-dnd-gold">
                            {(() => { const p = getCurrentDayPart(calendar); return p ? `${p.name} · ` : ''; })()}{formatTime(calendar)}
                        </span>
                        <span className="text-dnd-text/60 font-semibold">
                            {getMonthName(calendar)} {getDayOfMonth(calendar)}
                            {(() => { const s = calendar.seasons[getSeasonIndex(calendar)]?.name; return s ? `, ${s}` : ''; })()}
                        </span>
                        <span className="text-[10px] text-dnd-text/40 uppercase tracking-widest font-bold">
                            {getWeekdayName(calendar)} • Year {getYearNumber(calendar)} • Day {calendar.current_day + 1}
                        </span>
                    </div>

                    {/* Next up */}
                    {upcoming.length > 0 && (
                        <div>
                            <h4 className="text-[9px] font-bold uppercase tracking-[0.25em] text-dnd-text/30 mb-2">Upcoming</h4>
                            <div className="flex flex-wrap gap-2">
                                {upcoming.map(ev => (
                                    <div key={`${ev.clockId}-${ev.part}`} className="rounded-xl border border-dnd-gold/15 bg-dnd-gold/[0.05] px-3 py-2 max-w-[16rem]">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-bold text-dnd-gold truncate">{ev.title}</span>
                                            <span className="text-[9px] font-bold text-dnd-text/40 uppercase tracking-widest flex-shrink-0">{relativeLabel(ev)}</span>
                                        </div>
                                        <div className="text-[10px] text-dnd-text/50 font-semibold truncate mt-0.5">
                                            {ev.clockTitle} · part {ev.part}
                                        </div>
                                        <div className="text-[9px] text-dnd-text/30 font-bold mt-0.5 truncate">
                                            {ev.absoluteDay != null ? (() => {
                                                const p = getDateParts(calendar, ev.absoluteDay!);
                                                return `${p.monthName} ${p.dayOfMonth}, Year ${p.year}`;
                                            })() : ''}
                                            {ev.unit === 'hour' && ev.hour != null ? ` · ${formatHourLabel(calendar, ev.hour)}` : ''}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Month grid + agenda */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Month grid */}
                        <div className="rounded-2xl border border-white/5 bg-black/10 p-4">
                            <div className="flex items-center justify-between mb-3">
                                <button onClick={() => moveMonth(-1)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-dnd-text/50 hover:text-dnd-gold transition-all" title="Previous month">
                                    <Icon name="chevron-right" className="w-4 h-4 rotate-180" />
                                </button>
                                <div className="text-sm font-serif font-bold text-white text-center">
                                    {grid.monthName} <span className="text-dnd-gold">Year {viewYear}</span>
                                </div>
                                <button onClick={() => moveMonth(1)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-dnd-text/50 hover:text-dnd-gold transition-all" title="Next month">
                                    <Icon name="chevron-right" className="w-4 h-4" />
                                </button>
                            </div>
                            <div
                                className="grid gap-1 text-center"
                                style={{ gridTemplateColumns: `repeat(${Math.max(1, grid.weekdayNames.length || 7)}, minmax(0, 1fr))` }}
                            >
                                {(grid.weekdayNames.length > 0 ? grid.weekdayNames : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']).map((name, i) => (
                                    <div key={i} className="text-[8px] uppercase tracking-widest text-dnd-text/30 font-bold py-1 truncate" title={name}>{name}</div>
                                ))}
                                {Array.from({ length: grid.leadingBlanks }).map((_, i) => <div key={`blank-${i}`} />)}
                                {grid.cells.map(cell => {
                                    const dayEvents = eventsByDay.get(cell.absoluteDay) || [];
                                    const isSelected = selectedDay === cell.day;
                                    return (
                                        <button
                                            key={cell.day}
                                            onClick={() => setSelectedDay(isSelected ? null : cell.day)}
                                            className={cn(
                                                "relative aspect-square rounded-lg text-[11px] font-bold flex flex-col items-center justify-center border transition-all",
                                                cell.isToday
                                                    ? 'border-dnd-gold/60 bg-dnd-gold/15 text-dnd-gold'
                                                    : 'border-transparent text-dnd-text/60 hover:bg-white/5 hover:text-white',
                                                isSelected && 'ring-1 ring-dnd-gold bg-dnd-gold/10'
                                            )}
                                            title={dayEvents.length > 0 ? `${dayEvents.length} event${dayEvents.length === 1 ? '' : 's'}` : undefined}
                                        >
                                            {cell.day + 1}
                                            {dayEvents.length > 0 && (
                                                <span className="flex gap-0.5 mt-0.5">
                                                    {dayEvents.slice(0, 3).map((_, i) => <span key={i} className="w-1 h-1 rounded-full bg-dnd-gold" />)}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="mt-3 flex justify-center">
                                <button onClick={goToday} className="text-[9px] uppercase tracking-widest font-bold text-dnd-text/40 hover:text-dnd-gold transition-colors">
                                    Jump to today
                                </button>
                            </div>
                        </div>

                        {/* Agenda */}
                        <div className="rounded-2xl border border-white/5 bg-black/10 p-4 flex flex-col">
                            <div className="flex items-center justify-between mb-3">
                                <h4 className="text-[10px] font-bold uppercase tracking-widest text-dnd-gold">
                                    {selectedDay != null ? `${grid.monthName} ${selectedDay + 1}` : `${grid.monthName} — all events`}
                                </h4>
                                {selectedDay != null && (
                                    <button onClick={() => setSelectedDay(null)} className="text-[9px] uppercase tracking-widest font-bold text-dnd-text/40 hover:text-dnd-gold transition-colors">
                                        Whole month
                                    </button>
                                )}
                            </div>
                            {agendaGroups.length === 0 ? (
                                <div className="flex-1 flex items-center justify-center py-10 text-center px-4">
                                    <p className="text-xs italic text-dnd-text/30 font-medium">
                                        {allEvents.length === 0
                                            ? 'No clock events yet. Add events to a Progress Clock to plot them on the timeline.'
                                            : `No clock events this ${selectedDay != null ? 'day' : 'month'}.`}
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-4 max-h-[46vh] overflow-y-auto pr-1 custom-scrollbar">
                                    {agendaGroups.map(group => {
                                        const d = getDateParts(calendar, group.absoluteDay);
                                        return (
                                            <div key={group.absoluteDay}>
                                                <div className="flex items-center gap-2 mb-1.5">
                                                    <span className="text-[11px] font-bold text-white">{d.weekdayName}, {d.monthName} {d.dayOfMonth}</span>
                                                    <span className="text-[9px] text-dnd-text/40 uppercase tracking-widest font-bold truncate">{d.seasonName} · Year {d.year}</span>
                                                </div>
                                                <div className="space-y-1.5">
                                                    {group.events.map(ev => (
                                                        <div key={`${ev.clockId}-${ev.part}`} className="rounded-xl bg-white/[0.03] border border-white/5 px-3 py-2">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-xs font-bold text-dnd-gold truncate">{ev.title}</span>
                                                                <span className="text-[9px] uppercase tracking-widest font-bold text-dnd-text/40 flex-shrink-0">{ev.clockTitle} · part {ev.part}</span>
                                                            </div>
                                                            {ev.text && <p className="text-[11px] text-dnd-text/60 mt-0.5 leading-snug">{ev.text}</p>}
                                                            <div className="text-[9px] text-dnd-text/30 font-bold mt-1 uppercase tracking-widest">
                                                                {ev.unit === 'hour'
                                                                    ? `${ev.dayPart ? `${ev.dayPart} · ` : ''}${formatHourLabel(calendar, ev.hour)}`
                                                                    : 'All day'}
                                                                {' · '}{relativeLabel(ev)}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Triggered events + manual clocks */}
                    {(triggered.length > 0 || manualClocks.length > 0) && (
                        <div className="pt-3 border-t border-white/5 space-y-2">
                            {triggered.length > 0 && (
                                <div>
                                    <span className="text-[9px] uppercase tracking-widest text-dnd-text/30 font-bold mr-2">Already triggered</span>
                                    <span className="inline-flex flex-wrap gap-1.5 align-middle">
                                        {triggered.map(ev => (
                                            <span key={`${ev.clockId}-${ev.part}`} className="text-[9px] text-dnd-text/40 border border-white/5 rounded px-1.5 py-0.5" title={ev.text}>
                                                {ev.clockTitle}: {ev.title}
                                            </span>
                                        ))}
                                    </span>
                                </div>
                            )}
                            {manualClocks.length > 0 && (
                                <p className="text-[10px] text-dnd-text/30 italic font-medium">
                                    Not tracking the calendar (manual): {manualClocks.map(c => c.title).join(', ')}.
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
};

export default CampaignTimelineModal;
