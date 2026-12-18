import React, { useMemo } from 'react';
import {
  Container,
  CornerRadius,
  IconImage,
  IconTintColor,
  ListItem,
  MaterialLibrary,
  RoundedRectangleShapeProvider,
  TextColor,
  TextStyle,
  TextView,
  TimestampPosition,
  VerticalList,
} from '@wearables-ui-toolkit/mrbd';
import {
  calendarOutline,
  camcorderFilled,
  chevronRightOutline,
} from '@wearables-ui-toolkit/icons';
import { useCalendar } from '../context/CalendarContext';
import {
  dateKey,
  formatDayHeader,
  formatTime,
  formatWeekRange,
  getEventsForDay,
  getWeekDays,
  isSameDay,
  isToday,
  IT_WEEKDAYS_SHORT,
} from '../utils/dateUtils';
import { CalendarColorBadge } from './CalendarColorBadge';
import { DateNavBar } from './DateNavBar';

const dayTileShape = new RoundedRectangleShapeProvider(CornerRadius.XSMALL);

export const WeekView: React.FC = () => {
  const {
    events,
    selectedDate,
    setSelectedDate,
    shiftWeek,
    goToToday,
    openDayView,
    setSelectedEvent,
  } = useCalendar();

  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getEventsForDay>>();
    for (const d of weekDays) {
      map.set(dateKey(d), getEventsForDay(events, d));
    }
    return map;
  }, [weekDays, events]);

  const activeDayEvents = eventsByDay.get(dateKey(selectedDate)) ?? [];

  return (
    <div className="mrbd-tab-page">
      {/* Week Header Bar */}
      <DateNavBar
        label={formatWeekRange(selectedDate)}
        onPrev={() => shiftWeek(-1)}
        onCenter={goToToday}
        onNext={() => shiftWeek(1)}
        prevAriaLabel="Settimana precedente"
        centerAriaLabel="Torna alla settimana corrente"
        nextAriaLabel="Settimana successiva"
      />

      {/* 7-Day Horizontal Strip (Mon - Sun) */}
      <div className="mrbd-week-strip" role="tablist" aria-label="Giorni della settimana">
        {weekDays.map((day, idx) => {
          const key = dateKey(day);
          const dayEvs = eventsByDay.get(key) ?? [];
          const selected = isSameDay(day, selectedDate);
          const today = isToday(day);
          // Unique calendar colors for dots (up to 4)
          const uniqueColors = Array.from(new Set(dayEvs.map((e) => e.calendarColor))).slice(0, 4);

          return (
            <Container
              key={key}
              focusable
              clickable
              material={selected ? MaterialLibrary.card() : MaterialLibrary.default()}
              shapeProvider={dayTileShape}
              width="100%"
              height={88}
              onFocus={() => setSelectedDate(day)}
              onClick={() => openDayView(day)}
              aria-label={`${IT_WEEKDAYS_SHORT[idx]} ${day.getDate()}, ${dayEvs.length} impegni`}
              style={{
                outline: selected ? '1.5px solid var(--uit-color-accent-blue)' : 'none',
                borderRadius: 16,
              }}
              contentStyle={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 2px',
              }}
            >
              <TextView
                textStyle={TextStyle.META3}
                textColor={today ? TextColor.ACCENT : TextColor.SECONDARY}
              >
                {IT_WEEKDAYS_SHORT[idx]}
              </TextView>

              <span
                className={`mrbd-week-daynum ${today ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}
              >
                {day.getDate()}
              </span>

              <div className="mrbd-dots-row">
                {uniqueColors.length > 0 ? (
                  uniqueColors.map((color) => (
                    <span
                      key={color}
                      className="mrbd-mini-dot"
                      style={{ backgroundColor: color }}
                    />
                  ))
                ) : (
                  <span className="mrbd-mini-dot is-empty" />
                )}
              </div>
            </Container>
          );
        })}
      </div>

      {/* Selected Day Header inside Week View */}
      <div className="mrbd-week-subheader">
        <TextView textStyle={TextStyle.LABEL_EMPHASIZED} textColor={TextColor.PRIMARY}>
          {formatDayHeader(selectedDate)}
        </TextView>
        <TextView textStyle={TextStyle.META2} textColor={TextColor.SECONDARY}>
          {activeDayEvents.length === 0
            ? 'Libero'
            : activeDayEvents.length === 1
              ? '1 impegno'
              : `${activeDayEvents.length} impegni`}
        </TextView>
      </div>

      {/* Events for the focused day of the week */}
      {activeDayEvents.length === 0 ? (
        <div className="mrbd-empty-state compact">
          <IconImage source={calendarOutline} className="mrbd-empty-icon-sm" />
          <TextView textStyle={TextStyle.META1} textColor={TextColor.SECONDARY}>
            Nessun impegno in questo giorno
          </TextView>
        </div>
      ) : (
        <VerticalList className="mrbd-agenda-list" contentStyle={{ gap: 8 }}>
          {activeDayEvents.map((ev) => (
            <ListItem
              key={ev.id}
              title={ev.title}
              subtitle={ev.location ? `${ev.calendarName} • ${ev.location}` : ev.calendarName}
              timestamp={ev.allDay ? 'Tutto' : formatTime(ev.start)}
              timestampPosition={TimestampPosition.ACCESSORY_TOP}
              avatarPrimaryContent={
                <CalendarColorBadge color={ev.calendarColor} label={ev.calendarName} size="sm" />
              }
              accessoryIcon={ev.meetingLink ? camcorderFilled : chevronRightOutline}
              accessoryIconTintColor={
                ev.meetingLink ? IconTintColor.ACCENT : IconTintColor.SECONDARY
              }
              accessoryIconAlwaysVisible={Boolean(ev.meetingLink)}
              onClick={() => setSelectedEvent(ev)}
            />
          ))}
        </VerticalList>
      )}
    </div>
  );
};
