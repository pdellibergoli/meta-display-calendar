import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Chip,
  ChipStyle,
  Container,
  CornerRadius,
  IconImage,
  IconTintColor,
  IndeterminateLoader,
  IndeterminateLoaderSize,
  ListItem,
  MaterialLibrary,
  RoundedRectangleShapeProvider,
  SubtitleTextColor,
  TextColor,
  TextStyle,
  TextView,
  TimestampPosition,
  VerticalList,
} from '@wearables-ui-toolkit/mrbd';
import {
  calendarBadgeClockFilled,
  calendarOutline,
  camcorderFilled,
  chevronRightOutline,
  clockOutline,
  mapLocationPinOutline,
} from '@wearables-ui-toolkit/icons';
import { useCalendar } from '../context/CalendarContext';
import {
  formatDayHeader,
  formatTime,
  formatTimeRange,
  getEventsForDay,
  getRelativeEventStatus,
  isToday,
} from '../utils/dateUtils';
import { CalendarColorBadge } from './CalendarColorBadge';
import { DateNavBar } from './DateNavBar';

const heroShape = new RoundedRectangleShapeProvider(CornerRadius.SMALL);

export const DayView: React.FC = () => {
  const {
    events,
    selectedDate,
    shiftDay,
    goToToday,
    setSelectedEvent,
    selectedCalendarIds,
    calendars,
    isLoading,
    setActiveTab,
  } = useCalendar();

  const [now, setNow] = useState<Date>(() => new Date());

  // Keep relative countdowns ("In corso", "Tra 12 min") fresh every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const dayEvents = useMemo(
    () => getEventsForDay(events, selectedDate),
    [events, selectedDate]
  );

  const viewingToday = isToday(selectedDate);

  // Pick the active ("In corso") or next upcoming timed event for the HUD spotlight card
  const spotlightEvent = useMemo(() => {
    if (!viewingToday) return null;
    const timed = dayEvents.filter((ev) => !ev.allDay);
    const ongoing = timed.find((ev) => now >= ev.start && now < ev.end);
    if (ongoing) return ongoing;
    return timed.find((ev) => ev.start > now) ?? null;
  }, [viewingToday, dayEvents, now]);

  const listEvents = useMemo(() => {
    if (!spotlightEvent) return dayEvents;
    return dayEvents.filter((ev) => ev.id !== spotlightEvent.id);
  }, [dayEvents, spotlightEvent]);

  const spotlightStatus = spotlightEvent ? getRelativeEventStatus(spotlightEvent, now) : null;

  return (
    <div className="mrbd-tab-page">
      {/* Compact Date Navigation Bar */}
      <DateNavBar
        label={formatDayHeader(selectedDate)}
        onPrev={() => shiftDay(-1)}
        onCenter={goToToday}
        onNext={() => shiftDay(1)}
        prevAriaLabel="Giorno precedente"
        centerAriaLabel="Torna a oggi"
        nextAriaLabel="Giorno successivo"
      />

      {/* Meta status row */}
      <div className="mrbd-meta-row">
        <Chip
          text={
            dayEvents.length === 0
              ? 'Nessun impegno'
              : dayEvents.length === 1
                ? '1 impegno'
                : `${dayEvents.length} impegni`
          }
          icon={calendarOutline}
          chipStyle={ChipStyle.DEEMPHASIZED}
        />
        <Chip
          text={`${selectedCalendarIds.length}/${calendars.length} cal`}
          chipStyle={ChipStyle.DEEMPHASIZED}
          isLoading={isLoading}
        />
      </div>

      {/* Main scrollable agenda */}
      {isLoading && dayEvents.length === 0 ? (
        <div className="mrbd-empty-state">
          <IndeterminateLoader size={IndeterminateLoaderSize.LARGE} />
          <TextView textStyle={TextStyle.BODY2} textColor={TextColor.SECONDARY}>
            Sincronizzazione Google Calendar...
          </TextView>
        </div>
      ) : selectedCalendarIds.length === 0 ? (
        <div className="mrbd-empty-state">
          <IconImage source={calendarOutline} className="mrbd-empty-icon" />
          <TextView textStyle={TextStyle.BODY1_EMPHASIZED} textColor={TextColor.PRIMARY}>
            Nessun calendario attivo
          </TextView>
          <TextView textStyle={TextStyle.META1} textColor={TextColor.SECONDARY}>
            Attiva uno o più calendari dalla scheda Calendari.
          </TextView>
          <Button
            title="Scegli calendari"
            alwaysShowText
            onClick={() => setActiveTab(3)}
            style={{ marginTop: 12 }}
          />
        </div>
      ) : dayEvents.length === 0 ? (
        <div className="mrbd-empty-state">
          <IconImage source={calendarBadgeClockFilled} className="mrbd-empty-icon" />
          <TextView textStyle={TextStyle.BODY1_EMPHASIZED} textColor={TextColor.PRIMARY}>
            Giornata libera
          </TextView>
          <TextView textStyle={TextStyle.META1} textColor={TextColor.SECONDARY}>
            Nessun impegno nei calendari selezionati.
          </TextView>
        </div>
      ) : (
        <VerticalList className="mrbd-agenda-list" contentStyle={{ gap: 10 }}>
          {/* Next / Ongoing HUD Spotlight Card */}
          {spotlightEvent && spotlightStatus && (
            <Container
              focusable
              clickable
              material={MaterialLibrary.card()}
              shapeProvider={heroShape}
              width="100%"
              onClick={() => setSelectedEvent(spotlightEvent)}
              contentStyle={{
                padding: '14px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div className="mrbd-spotlight-top">
                <div className="mrbd-spotlight-pill">
                  <span
                    className="mrbd-color-dot"
                    style={{ backgroundColor: spotlightEvent.calendarColor }}
                  />
                  <TextView
                    textStyle={TextStyle.META2_EMPHASIZED}
                    textColor={spotlightStatus.isLive ? TextColor.ACCENT : TextColor.PRIMARY}
                  >
                    {spotlightStatus.label}
                  </TextView>
                </div>
                <TextView textStyle={TextStyle.META2} textColor={TextColor.SECONDARY}>
                  {formatTimeRange(spotlightEvent)}
                </TextView>
              </div>

              <TextView
                textStyle={TextStyle.HEADING2}
                textColor={TextColor.PRIMARY}
                className="mrbd-clamp-1"
              >
                {spotlightEvent.title}
              </TextView>

              <div className="mrbd-spotlight-meta">
                {spotlightEvent.location || spotlightEvent.meetingLink ? (
                  <>
                    <span className="mrbd-inline-meta">
                      <IconImage
                        source={
                          spotlightEvent.meetingLink ? camcorderFilled : mapLocationPinOutline
                        }
                        className="mrbd-tiny-icon"
                      />
                      <TextView
                        textStyle={TextStyle.META2}
                        textColor={TextColor.SECONDARY}
                        className="mrbd-clamp-1"
                      >
                        {spotlightEvent.location || 'Videochiamata'}
                      </TextView>
                    </span>
                    <TextView
                      textStyle={TextStyle.META2}
                      textColor={TextColor.PLACEHOLDER}
                      className="mrbd-clamp-1 mrbd-spotlight-cal"
                    >
                      {spotlightEvent.calendarName}
                    </TextView>
                  </>
                ) : (
                  <span className="mrbd-inline-meta">
                    <IconImage source={calendarOutline} className="mrbd-tiny-icon" />
                    <TextView
                      textStyle={TextStyle.META2}
                      textColor={TextColor.SECONDARY}
                      className="mrbd-clamp-1"
                    >
                      {spotlightEvent.calendarName}
                    </TextView>
                  </span>
                )}
              </div>
            </Container>
          )}

          {/* Chronological list of remaining events */}
          {listEvents.map((ev) => {
            const status = viewingToday ? getRelativeEventStatus(ev, now) : null;
            const subtitleParts = [ev.calendarName];
            if (ev.location) subtitleParts.push(ev.location);

            return (
              <ListItem
                key={ev.id}
                title={ev.title}
                subtitle={subtitleParts.join(' • ')}
                subtitleTextColor={
                  status?.isPast ? SubtitleTextColor.SECONDARY : SubtitleTextColor.PRIMARY
                }
                timestamp={ev.allDay ? 'Tutto' : formatTime(ev.start)}
                timestampPosition={TimestampPosition.ACCESSORY_TOP}
                avatarPrimaryContent={
                  <CalendarColorBadge
                    color={ev.calendarColor}
                    label={ev.calendarName}
                    dimmed={status?.isPast}
                  />
                }
                accessoryIcon={ev.meetingLink ? camcorderFilled : chevronRightOutline}
                accessoryIconTintColor={
                  ev.meetingLink ? IconTintColor.ACCENT : IconTintColor.SECONDARY
                }
                accessoryIconAlwaysVisible={Boolean(ev.meetingLink)}
                onClick={() => setSelectedEvent(ev)}
              />
            );
          })}

          {spotlightEvent && listEvents.length === 0 && (
            <div className="mrbd-footer-note">
              <IconImage source={clockOutline} className="mrbd-tiny-icon" />
              <TextView textStyle={TextStyle.META2} textColor={TextColor.SECONDARY}>
                Nessun altro impegno in giornata
              </TextView>
            </div>
          )}
        </VerticalList>
      )}
    </div>
  );
};
