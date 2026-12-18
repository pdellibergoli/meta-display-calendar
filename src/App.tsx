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
import { GlassesPairingModal } from './components/GlassesPairingModal';
import { DeviceSimulatorFrame } from './components/DeviceSimulatorFrame';
import { PhoneCompanionView } from './components/PhoneCompanionView';

function isPhoneCompanionRoute(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return (
    path === '/phone' ||
    path === '/companion' ||
    params.get('companion') === '1' ||
    params.has('pair')
  );
}

const CalendarShell: React.FC = () => {
  const { activeTab, setActiveTab, isLoading, selectedEvent, isPairingModalOpen } = useCalendar();
  const hasModalOpen = Boolean(selectedEvent) || isPairingModalOpen;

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
        useBackButtonForHome={!hasModalOpen}
        navigationLocked={hasModalOpen}
        enableTopPadding
        ariaLabel="Navigazione calendario"
      >
        <DayView />
        <WeekView />
        <MonthView />
        <CalendarsView />
      </SubNavigationPager>

      <EventDetailModal />
      <GlassesPairingModal />
    </div>
  );
};

export const App: React.FC = () => {
  if (isPhoneCompanionRoute()) {
    return <PhoneCompanionView />;
  }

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
