import React, { useMemo } from 'react';
import { App as MRBDApp, SubNavigationPager } from '@wearables-ui-toolkit/mrbd';
import type { SubNavigationItem } from '@wearables-ui-toolkit/mrbd';
import {
  calendarBadgeClockFilled,
  grid9Filled,
  listBadgeSettingsOutline,
  listBulletOutline,
} from '@wearables-ui-toolkit/icons';
import { CalendarProvider, useCalendar } from './context/CalendarContext';
import { DayView } from './components/DayView';
import { WeekView } from './components/WeekView';
import { MonthView } from './components/MonthView';
import { CalendarsView } from './components/CalendarsView';
import { EventDetailModal } from './components/EventDetailModal';
import { DeviceSimulatorFrame } from './components/DeviceSimulatorFrame';

const CalendarShell: React.FC = () => {
  const { activeTab, setActiveTab, isLoading, selectedEvent } = useCalendar();

  const navItems = useMemo<SubNavigationItem[]>(
    () => [
      {
        label: 'Giorno',
        icon: calendarBadgeClockFilled,
      },
      {
        label: 'Settimana',
        icon: listBulletOutline,
      },
      {
        label: 'Mese',
        icon: grid9Filled,
      },
      {
        label: 'Calendari',
        icon: listBadgeSettingsOutline,
        isLoading,
      },
    ],
    [isLoading]
  );

  return (
    <div className="mrbd-calendar-shell">
      <SubNavigationPager
        items={navItems}
        currentPageIndex={activeTab}
        onPageChange={(newIdx) => setActiveTab(newIdx)}
        homeIndex={0}
        useBackButtonForHome={!selectedEvent}
        navigationLocked={Boolean(selectedEvent)}
        enableTopPadding
        ariaLabel="Navigazione calendario"
      >
        <DayView />
        <WeekView />
        <MonthView />
        <CalendarsView />
      </SubNavigationPager>

      <EventDetailModal />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <DeviceSimulatorFrame>
      <MRBDApp>
        <CalendarProvider>
          <CalendarShell />
        </CalendarProvider>
      </MRBDApp>
    </DeviceSimulatorFrame>
  );
};

export default App;
