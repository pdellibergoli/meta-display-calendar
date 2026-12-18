import type { CalendarEvent } from '../types/calendar';

export const IT_WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'] as const;
export const IT_WEEKDAYS_NARROW = ['L', 'M', 'M', 'G', 'V', 'S', 'D'] as const;
export const IT_WEEKDAYS_LONG = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
] as const;

export const IT_MONTHS_LONG = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
] as const;

export const IT_MONTHS_SHORT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
] as const;

/** Monday-first index (0 = Mon, 6 = Sun) */
export function getMondayWeekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return result;
}

export function addMonths(date: Date, months: number): Date {
  const targetYear = date.getFullYear();
  const targetMonth = date.getMonth() + months;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(date.getDate(), maxDay));
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isToday(date: Date): boolean {
  return isSameDay(date, new Date());
}

export function startOfWeekMonday(date: Date): Date {
  const idx = getMondayWeekdayIndex(date);
  return addDays(startOfDay(date), -idx);
}

export function getWeekDays(date: Date): Date[] {
  const monday = startOfWeekMonday(date);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export interface MonthGridCell {
  date: Date;
  inCurrentMonth: boolean;
}

/** Returns 35 or 42 cells (5 or 6 full Mon–Sun weeks) covering the month */
export function getMonthGrid(year: number, month: number): MonthGridCell[] {
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = getMondayWeekdayIndex(firstOfMonth);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth <= 35 ? 35 : 42;
  const gridStart = addDays(firstOfMonth, -startOffset);

  return Array.from({ length: totalCells }, (_, i) => {
    const cellDate = addDays(gridStart, i);
    return {
      date: cellDate,
      inCurrentMonth: cellDate.getMonth() === month,
    };
  });
}

export function dateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function formatTimeRange(event: CalendarEvent): string {
  if (event.allDay) return 'Tutto il giorno';
  return `${formatTime(event.start)} – ${formatTime(event.end)}`;
}

export function formatDayHeader(date: Date): string {
  const wd = IT_WEEKDAYS_SHORT[getMondayWeekdayIndex(date)];
  const mon = IT_MONTHS_SHORT[date.getMonth()];
  if (isToday(date)) {
    return `Oggi • ${wd} ${date.getDate()} ${mon}`;
  }
  return `${wd} ${date.getDate()} ${mon}`;
}

export function formatFullDate(date: Date): string {
  const wd = IT_WEEKDAYS_LONG[getMondayWeekdayIndex(date)];
  const mon = IT_MONTHS_LONG[date.getMonth()];
  return `${wd} ${date.getDate()} ${mon} ${date.getFullYear()}`;
}

export function formatWeekRange(date: Date): string {
  const days = getWeekDays(date);
  const first = days[0];
  const last = days[6];
  if (first.getMonth() === last.getMonth()) {
    return `${first.getDate()}–${last.getDate()} ${IT_MONTHS_SHORT[first.getMonth()]}`;
  }
  return `${first.getDate()} ${IT_MONTHS_SHORT[first.getMonth()]} – ${last.getDate()} ${IT_MONTHS_SHORT[last.getMonth()]}`;
}

export function formatMonthTitle(date: Date): string {
  return `${IT_MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
}

/** Check if an event overlaps a given local calendar day */
export function eventOccursOnDay(event: CalendarEvent, day: Date): boolean {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = endOfDay(day).getTime();
  const evStart = event.start.getTime();
  const evEnd = event.end.getTime();

  if (event.allDay) {
    // Google all-day end is exclusive (midnight of next day), normalize inclusive check
    const inclusiveEnd = evEnd > evStart ? evEnd - 1 : evEnd;
    return evStart <= dayEnd && inclusiveEnd >= dayStart;
  }

  return evStart <= dayEnd && evEnd > dayStart;
}

export function getEventsForDay(events: CalendarEvent[], day: Date): CalendarEvent[] {
  return events
    .filter((ev) => eventOccursOnDay(ev, day))
    .sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.start.getTime() - b.start.getTime();
    });
}

export function getRelativeEventStatus(
  event: CalendarEvent,
  now: Date = new Date()
): { label: string; isLive: boolean; isPast: boolean } {
  if (event.allDay) {
    return { label: 'Tutto il giorno', isLive: isSameDay(event.start, now), isPast: false };
  }
  const nowMs = now.getTime();
  const startMs = event.start.getTime();
  const endMs = event.end.getTime();

  if (nowMs >= startMs && nowMs < endMs) {
    const minsLeft = Math.max(1, Math.round((endMs - nowMs) / 60000));
    return {
      label: minsLeft >= 60 ? `In corso • -${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m` : `In corso • -${minsLeft} min`,
      isLive: true,
      isPast: false,
    };
  }

  if (nowMs < startMs) {
    const minsUntil = Math.round((startMs - nowMs) / 60000);
    if (minsUntil < 60) {
      return { label: `Tra ${Math.max(1, minsUntil)} min`, isLive: false, isPast: false };
    }
    const hours = Math.floor(minsUntil / 60);
    const rem = minsUntil % 60;
    return {
      label: rem > 0 ? `Tra ${hours}h ${rem}m` : `Tra ${hours}h`,
      isLive: false,
      isPast: false,
    };
  }

  return { label: 'Concluso', isLive: false, isPast: true };
}
