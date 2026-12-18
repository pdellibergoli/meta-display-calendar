import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Toast } from '@wearables-ui-toolkit/mrbd';
import {
  arrowsSyncCloudOutline,
  calendarBadgeCheckFilled,
  circleInfoOutline,
} from '@wearables-ui-toolkit/icons';
import type {
  CalendarEvent,
  GoogleCalendarInfo,
  GoogleUserProfile,
  SyncMode,
} from '../types/calendar';
import { DEMO_CALENDARS, generateDemoEvents } from '../services/demoData';
import {
  consumeOAuthRedirectHash,
  fetchGoogleCalendars,
  fetchGoogleEvents,
  fetchGoogleUserProfile,
  getSavedClientId,
  getStoredSelectedCalendarIds,
  getStoredSyncMode,
  getStoredToken,
  requestGoogleAccessToken,
  revokeGoogleAccess,
  saveClientId,
  saveSelectedCalendarIds,
  saveSyncMode,
} from '../services/googleCalendar';
import { addDays, addMonths, startOfDay } from '../utils/dateUtils';

interface CalendarContextValue {
  mode: SyncMode;
  isGoogleConnected: boolean;
  userProfile: GoogleUserProfile | null;
  clientId: string;
  setClientId: (id: string) => void;
  calendars: GoogleCalendarInfo[];
  selectedCalendarIds: string[];
  events: CalendarEvent[];
  allUnfilteredEventsCountByCalendar: Record<string, number>;
  isLoading: boolean;
  error: string | null;
  lastSyncedAt: Date | null;
  selectedDate: Date;
  setSelectedDate: (date: Date) => void;
  shiftDay: (delta: number) => void;
  shiftWeek: (delta: number) => void;
  shiftMonth: (delta: number) => void;
  goToToday: () => void;
  activeTab: number;
  setActiveTab: (index: number) => void;
  openDayView: (date: Date) => void;
  selectedEvent: CalendarEvent | null;
  setSelectedEvent: (event: CalendarEvent | null) => void;
  toggleCalendar: (calendarId: string) => void;
  selectOnlyCalendar: (calendarId: string) => void;
  selectAllCalendars: () => void;
  connectGoogle: (useRedirect?: boolean) => Promise<void>;
  disconnectGoogle: () => void;
  switchToDemo: () => void;
  syncNow: () => Promise<void>;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

export const CalendarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [clientId, setClientIdState] = useState<string>(() => getSavedClientId());
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    const redirected = consumeOAuthRedirectHash();
    if (redirected) return redirected.accessToken;
    return getStoredToken();
  });

  const [mode, setMode] = useState<SyncMode>(() => {
    if (getStoredToken()) return 'google';
    return getStoredSyncMode() === 'google' && getStoredToken() ? 'google' : 'demo';
  });

  const [userProfile, setUserProfile] = useState<GoogleUserProfile | null>(null);
  const [calendars, setCalendars] = useState<GoogleCalendarInfo[]>(DEMO_CALENDARS);
  const [selectedCalendarIds, setSelectedCalendarIds] = useState<string[]>(() => {
    const stored = getStoredSelectedCalendarIds('demo');
    return stored ?? DEMO_CALENDARS.map((c) => c.id);
  });

  const [demoEvents] = useState<CalendarEvent[]>(() => generateDemoEvents(new Date()));
  const [googleEvents, setGoogleEvents] = useState<CalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(new Date());

  const [selectedDate, setSelectedDateState] = useState<Date>(() => startOfDay(new Date()));
  const [activeTab, setActiveTab] = useState<number>(() => {
    const t = Number(new URLSearchParams(window.location.search).get('tab'));
    return Number.isInteger(t) && t >= 0 && t <= 3 ? t : 0;
  });
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const fetchedRangeKeyRef = useRef<string>('');

  const setClientId = useCallback((id: string) => {
    setClientIdState(id);
    saveClientId(id);
  }, []);

  const setSelectedDate = useCallback((date: Date) => {
    setSelectedDateState(startOfDay(date));
  }, []);

  const shiftDay = useCallback((delta: number) => {
    setSelectedDateState((prev) => addDays(prev, delta));
  }, []);

  const shiftWeek = useCallback((delta: number) => {
    setSelectedDateState((prev) => addDays(prev, delta * 7));
  }, []);

  const shiftMonth = useCallback((delta: number) => {
    setSelectedDateState((prev) => addMonths(prev, delta));
  }, []);

  const goToToday = useCallback(() => {
    setSelectedDateState(startOfDay(new Date()));
  }, []);

  const openDayView = useCallback((date: Date) => {
    setSelectedDateState(startOfDay(date));
    setActiveTab(0);
  }, []);

  const loadGoogleData = useCallback(
    async (token: string, anchorDate: Date, forceRefreshCalendars = false) => {
      setIsLoading(true);
      setError(null);
      try {
        let activeCals = calendars;
        let activeSelectedIds = selectedCalendarIds;

        if (forceRefreshCalendars || mode !== 'google' || calendars === DEMO_CALENDARS) {
          const [fetchedCals, profile] = await Promise.all([
            fetchGoogleCalendars(token),
            fetchGoogleUserProfile(token),
          ]);
          activeCals = fetchedCals;
          setCalendars(fetchedCals);
          if (profile) setUserProfile(profile);

          const savedIds = getStoredSelectedCalendarIds('google');
          const validSaved = savedIds?.filter((id) => fetchedCals.some((c) => c.id === id));
          if (validSaved && validSaved.length > 0) {
            activeSelectedIds = validSaved;
          } else {
            const primary = fetchedCals.find((c) => c.primary);
            activeSelectedIds = primary
              ? [primary.id]
              : fetchedCals.slice(0, 3).map((c) => c.id);
          }
          setSelectedCalendarIds(activeSelectedIds);
          saveSelectedCalendarIds('google', activeSelectedIds);
        }

        const timeMin = addDays(anchorDate, -45);
        const timeMax = addDays(anchorDate, 60);
        const calsToFetch = activeCals.filter((c) => activeSelectedIds.includes(c.id));

        const fetchedEvents = await fetchGoogleEvents(token, calsToFetch, timeMin, timeMax);
        setGoogleEvents(fetchedEvents);
        setLastSyncedAt(new Date());
        fetchedRangeKeyRef.current = `${anchorDate.getFullYear()}-${anchorDate.getMonth()}|${activeSelectedIds.join(',')}`;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Errore di sincronizzazione';
        setError(message);
        if (message.includes('scaduta')) {
          setAccessToken(null);
          setMode('demo');
          setCalendars(DEMO_CALENDARS);
        }
        Toast.show(message, undefined, circleInfoOutline);
      } finally {
        setIsLoading(false);
      }
    },
    [calendars, mode, selectedCalendarIds]
  );

  // Initial load if returning from OAuth redirect or having a valid token
  useEffect(() => {
    if (accessToken && mode === 'google') {
      void loadGoogleData(accessToken, selectedDate, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch when selected month or chosen Google calendars change
  useEffect(() => {
    if (mode !== 'google' || !accessToken) return;
    if (calendars === DEMO_CALENDARS) return;

    const rangeKey = `${selectedDate.getFullYear()}-${selectedDate.getMonth()}|${selectedCalendarIds.join(',')}`;
    if (rangeKey === fetchedRangeKeyRef.current) return;

    void loadGoogleData(accessToken, selectedDate, false);
  }, [mode, accessToken, selectedDate, selectedCalendarIds, calendars, loadGoogleData]);

  const connectGoogle = useCallback(
    async (useRedirect = false) => {
      if (!clientId.trim()) {
        setError('Inserisci il tuo Google OAuth Client ID qui sotto per connetterti.');
        Toast.show('Client ID Google mancante', 'Configuralo nei Calendari', circleInfoOutline);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const token = await requestGoogleAccessToken(clientId, { useRedirect });
        setAccessToken(token);
        setMode('google');
        saveSyncMode('google');
        await loadGoogleData(token, selectedDate, true);
        Toast.show('Google Calendar connesso', 'Scegli i tuoi calendari', calendarBadgeCheckFilled);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Connessione Google fallita';
        setError(msg);
        Toast.show(msg, undefined, circleInfoOutline);
        setIsLoading(false);
      }
    },
    [clientId, loadGoogleData, selectedDate]
  );

  const disconnectGoogle = useCallback(() => {
    revokeGoogleAccess(accessToken);
    setAccessToken(null);
    setUserProfile(null);
    setGoogleEvents([]);
    setMode('demo');
    saveSyncMode('demo');
    setCalendars(DEMO_CALENDARS);
    const savedDemo = getStoredSelectedCalendarIds('demo');
    setSelectedCalendarIds(savedDemo ?? DEMO_CALENDARS.map((c) => c.id));
    fetchedRangeKeyRef.current = '';
    setError(null);
    Toast.show('Disconnesso da Google', 'Modalità Demo attiva', circleInfoOutline);
  }, [accessToken]);

  const switchToDemo = useCallback(() => {
    setMode('demo');
    saveSyncMode('demo');
    setCalendars(DEMO_CALENDARS);
    const savedDemo = getStoredSelectedCalendarIds('demo');
    setSelectedCalendarIds(savedDemo ?? DEMO_CALENDARS.map((c) => c.id));
    setError(null);
    setLastSyncedAt(new Date());
    Toast.show('Modalità Demo attiva', '4 calendari di esempio', calendarBadgeCheckFilled);
  }, []);

  const syncNow = useCallback(async () => {
    if (mode === 'google' && accessToken) {
      fetchedRangeKeyRef.current = '';
      await loadGoogleData(accessToken, selectedDate, true);
      Toast.show('Calendari sincronizzati', undefined, arrowsSyncCloudOutline);
    } else {
      setLastSyncedAt(new Date());
      Toast.show('Agenda Demo aggiornata', undefined, arrowsSyncCloudOutline);
    }
  }, [mode, accessToken, loadGoogleData, selectedDate]);

  const toggleCalendar = useCallback(
    (calendarId: string) => {
      setSelectedCalendarIds((prev) => {
        const exists = prev.includes(calendarId);
        const next = exists ? prev.filter((id) => id !== calendarId) : [...prev, calendarId];
        saveSelectedCalendarIds(mode, next);
        const cal = calendars.find((c) => c.id === calendarId);
        if (cal) {
          Toast.show(
            cal.summary,
            exists ? 'Nascosto' : 'Visibile',
            calendarBadgeCheckFilled
          );
        }
        return next;
      });
    },
    [mode, calendars]
  );

  const selectOnlyCalendar = useCallback(
    (calendarId: string) => {
      const next = [calendarId];
      setSelectedCalendarIds(next);
      saveSelectedCalendarIds(mode, next);
      const cal = calendars.find((c) => c.id === calendarId);
      if (cal) {
        Toast.show(`Solo ${cal.summary}`, undefined, calendarBadgeCheckFilled);
      }
    },
    [mode, calendars]
  );

  const selectAllCalendars = useCallback(() => {
    const allIds = calendars.map((c) => c.id);
    setSelectedCalendarIds(allIds);
    saveSelectedCalendarIds(mode, allIds);
    Toast.show('Tutti i calendari attivi', `${allIds.length} selezionati`, calendarBadgeCheckFilled);
  }, [mode, calendars]);

  const activeEvents = useMemo(() => {
    const source = mode === 'google' ? googleEvents : demoEvents;
    const selectedSet = new Set(selectedCalendarIds);
    return source.filter((ev) => selectedSet.has(ev.calendarId));
  }, [mode, googleEvents, demoEvents, selectedCalendarIds]);

  const allUnfilteredEventsCountByCalendar = useMemo(() => {
    const source = mode === 'google' ? googleEvents : demoEvents;
    const counts: Record<string, number> = {};
    for (const ev of source) {
      counts[ev.calendarId] = (counts[ev.calendarId] ?? 0) + 1;
    }
    return counts;
  }, [mode, googleEvents, demoEvents]);

  const value = useMemo<CalendarContextValue>(
    () => ({
      mode,
      isGoogleConnected: mode === 'google' && Boolean(accessToken),
      userProfile,
      clientId,
      setClientId,
      calendars,
      selectedCalendarIds,
      events: activeEvents,
      allUnfilteredEventsCountByCalendar,
      isLoading,
      error,
      lastSyncedAt,
      selectedDate,
      setSelectedDate,
      shiftDay,
      shiftWeek,
      shiftMonth,
      goToToday,
      activeTab,
      setActiveTab,
      openDayView,
      selectedEvent,
      setSelectedEvent,
      toggleCalendar,
      selectOnlyCalendar,
      selectAllCalendars,
      connectGoogle,
      disconnectGoogle,
      switchToDemo,
      syncNow,
    }),
    [
      mode,
      accessToken,
      userProfile,
      clientId,
      setClientId,
      calendars,
      selectedCalendarIds,
      activeEvents,
      allUnfilteredEventsCountByCalendar,
      isLoading,
      error,
      lastSyncedAt,
      selectedDate,
      setSelectedDate,
      shiftDay,
      shiftWeek,
      shiftMonth,
      goToToday,
      activeTab,
      openDayView,
      selectedEvent,
      toggleCalendar,
      selectOnlyCalendar,
      selectAllCalendars,
      connectGoogle,
      disconnectGoogle,
      switchToDemo,
      syncNow,
    ]
  );

  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>;
};

export function useCalendar(): CalendarContextValue {
  const ctx = useContext(CalendarContext);
  if (!ctx) {
    throw new Error('useCalendar must be used inside CalendarProvider');
  }
  return ctx;
}
