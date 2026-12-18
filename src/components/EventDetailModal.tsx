import React from 'react';
import {
  Button,
  ButtonGroup,
  ButtonGroupAlignment,
  IconTintColor,
  Modal,
  useBackNavigation,
} from '@wearables-ui-toolkit/mrbd';
import {
  arrowLeftOutline,
  calendarOutline,
  camcorderFilled,
  clockOutline,
  documentOutline,
  globeOutline,
  mapLocationPinOutline,
} from '@wearables-ui-toolkit/icons';
import type { ModalListItem } from '@wearables-ui-toolkit/mrbd';
import { useCalendar } from '../context/CalendarContext';
import { formatFullDate, formatTimeRange } from '../utils/dateUtils';
import { CalendarColorBadge } from './CalendarColorBadge';

export const EventDetailModal: React.FC = () => {
  const { selectedEvent, setSelectedEvent } = useCalendar();

  // Bind glasses Escape / Back gesture to close the event detail modal
  useBackNavigation(() => {
    if (selectedEvent) {
      setSelectedEvent(null);
      return true;
    }
    return false;
  });

  if (!selectedEvent) return null;

  const detailItems: ModalListItem[] = [
    {
      icon: clockOutline,
      description: `${formatFullDate(selectedEvent.start)} • ${formatTimeRange(selectedEvent)}`,
      iconColor: IconTintColor.ACCENT,
    },
    {
      icon: calendarOutline,
      description: `Calendario: ${selectedEvent.calendarName}`,
      iconColor: IconTintColor.PRIMARY,
    },
  ];

  if (selectedEvent.location) {
    detailItems.push({
      icon: selectedEvent.meetingLink ? camcorderFilled : mapLocationPinOutline,
      description: selectedEvent.location,
      iconColor: selectedEvent.meetingLink ? IconTintColor.ACCENT : IconTintColor.SECONDARY,
    });
  }

  if (selectedEvent.description) {
    // Strip basic HTML tags if Google Calendar event descriptions include them
    const plainDesc = selectedEvent.description
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (plainDesc) {
      detailItems.push({
        icon: documentOutline,
        description: plainDesc.length > 140 ? `${plainDesc.slice(0, 137)}...` : plainDesc,
        iconColor: IconTintColor.SECONDARY,
      });
    }
  }

  const externalUrl = selectedEvent.meetingLink || selectedEvent.htmlLink;

  return (
    <div
      className="mrbd-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={selectedEvent.title}
    >
      <Modal
        title={selectedEvent.title}
        avatarPrimaryContent={
          <CalendarColorBadge
            color={selectedEvent.calendarColor}
            label={selectedEvent.calendarName}
          />
        }
        listItems={detailItems}
        buttons={
          <ButtonGroup alignment={ButtonGroupAlignment.CENTER}>
            {externalUrl && (
              <Button
                title={selectedEvent.meetingLink ? 'Videochiamata' : 'Apri'}
                alwaysShowText
                icon={selectedEvent.meetingLink ? camcorderFilled : globeOutline}
                iconTintColor={IconTintColor.ACCENT}
                onClick={() => window.open(externalUrl, '_blank', 'noopener,noreferrer')}
              />
            )}
            <Button
              title="Indietro"
              alwaysShowText
              icon={arrowLeftOutline}
              onClick={() => setSelectedEvent(null)}
            />
          </ButtonGroup>
        }
      />
    </div>
  );
};
