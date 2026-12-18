import React, { useMemo } from 'react';
import {
  Container,
  CornerRadius,
  MaterialLibrary,
  RoundedRectangleShapeProvider,
  StaticContainer,
  TextColor,
  TextStyle,
  TextView,
} from '@wearables-ui-toolkit/mrbd';
import { useCalendar } from '../context/CalendarContext';
import {
  dateKey,
  formatDayHeader,
  formatMonthTitle,
  formatTime,
  getEventsForDay,
  getMonthGrid,
  isSameDay,
  isToday,
  IT_WEEKDAYS_NARROW,
} from '../utils/dateUtils';
import { DateNavBar } from './DateNavBar';

const cellShape = new RoundedRectangleShapeProvider(CornerRadius.XXSMALL);
const footerShape = new RoundedRectangleShapeProvider(CornerRadius.XSMALL);

export const MonthView: React.FC = () => {
  const {
    events,
    selectedDate,
    setSelectedDate,
    shiftMonth,
    goToToday,
    openDayView,
  } = useCalendar();

  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();

  const cells = useMemo(() => getMonthGrid(year, month), [year, month]);
  const rowsCount = cells.length / 7;

  const eventsByDateKey = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getEventsForDay>>();
    for (const cell of cells) {
      const key = dateKey(cell.date);
      const dayEvs = getEventsForDay(events, cell.date);
      if (dayEvs.length > 0) {
        map.set(key, dayEvs);
      }
    }
    return map;
  }, [cells, events]);

  const focusedDayEvents = eventsByDateKey.get(dateKey(selectedDate)) ?? [];
  const firstFocusedEvent = focusedDayEvents[0];

  return (
    <div className="mrbd-tab-page mrbd-month-page">
      {/* Month Header Bar */}
      <DateNavBar
        label={formatMonthTitle(selectedDate)}
        onPrev={() => shiftMonth(-1)}
        onCenter={goToToday}
        onNext={() => shiftMonth(1)}
        prevAriaLabel="Mese precedente"
        centerAriaLabel="Torna al mese corrente"
        nextAriaLabel="Mese successivo"
      />

      {/* Weekday Column Headers (L M M G V S D) */}
      <div className="mrbd-month-weekdays" aria-hidden="true">
        {IT_WEEKDAYS_NARROW.map((letter, idx) => (
          <div key={idx} className="mrbd-month-weekday">
            <TextView textStyle={TextStyle.META3} textColor={TextColor.SECONDARY}>
              {letter}
            </TextView>
          </div>
        ))}
      </div>

      {/* Month Grid (5 or 6 rows × 7 cols) */}
      <div
        className="mrbd-month-grid"
        style={{ gridTemplateRows: `repeat(${rowsCount}, minmax(0, 1fr))` }}
      >
        {cells.map((cell) => {
          const key = dateKey(cell.date);
          const cellEvents = eventsByDateKey.get(key) ?? [];
          const today = isToday(cell.date);
          const selected = isSameDay(cell.date, selectedDate);
          const dotColors = Array.from(new Set(cellEvents.map((e) => e.calendarColor))).slice(0, 3);

          return (
            <Container
              key={key}
              focusable
              clickable
              material={selected ? MaterialLibrary.card() : MaterialLibrary.default()}
              shapeProvider={cellShape}
              width="100%"
              height="100%"
              onFocus={() => setSelectedDate(cell.date)}
              onClick={() => openDayView(cell.date)}
              aria-label={`${cell.date.getDate()} ${formatMonthTitle(cell.date)}, ${cellEvents.length} impegni`}
              style={{
                opacity: cell.inCurrentMonth ? 1 : 0.34,
                outline: today
                  ? '1.5px solid var(--uit-color-accent-blue)'
                  : selected
                    ? '1.5px solid rgba(255,255,255,0.45)'
                    : 'none',
                borderRadius: 10,
              }}
              contentStyle={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                padding: '2px',
              }}
            >
              <span className={`mrbd-month-num ${today ? 'is-today' : ''}`}>
                {cell.date.getDate()}
              </span>
              <div className="mrbd-dots-row compact">
                {dotColors.map((color) => (
                  <span
                    key={color}
                    className="mrbd-micro-dot"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </Container>
          );
        })}
      </div>

      {/* Glanceable Preview Strip for Focused Day */}
      <StaticContainer
        material={MaterialLibrary.defaultStatic()}
        shapeProvider={footerShape}
        width="100%"
        contentStyle={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div className="mrbd-month-footer-left">
          <TextView textStyle={TextStyle.META2_EMPHASIZED} textColor={TextColor.PRIMARY}>
            {formatDayHeader(selectedDate)}
          </TextView>
          <TextView
            textStyle={TextStyle.META2}
            textColor={TextColor.SECONDARY}
            className="mrbd-clamp-1"
          >
            {firstFocusedEvent
              ? `${firstFocusedEvent.allDay ? 'Tutto il giorno' : formatTime(firstFocusedEvent.start)} • ${firstFocusedEvent.title}${focusedDayEvents.length > 1 ? ` (+${focusedDayEvents.length - 1})` : ''}`
              : 'Nessun impegno • Premi per aprire'}
          </TextView>
        </div>
        <div className="mrbd-month-footer-count">
          <TextView textStyle={TextStyle.LABEL_EMPHASIZED} textColor={TextColor.ACCENT}>
            {focusedDayEvents.length}
          </TextView>
        </div>
      </StaticContainer>
    </div>
  );
};
