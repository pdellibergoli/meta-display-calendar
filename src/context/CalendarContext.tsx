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
  getStoredRefreshToken,
  getStoredSelectedCalendarIds,
  getStoredSyncMode,
  getStoredToken,
  requestGoogleAccessToken,
  revokeGoogleAccess,
  saveClientId,
  saveSelectedCalendarIds,
  saveSyncMode,
  storeRefreshToken,
  storeToken,
} from '../services/googleCalendar';
import {
  getServerOAuthCapabilities,
  pollPairingCode,
  refreshGoogleAccessToken,
} from '../services/pairingService';
import { addDays, addMonths, startOfDay } from '../utils/dateUtils';

export interface SmartphonePairingResult {
  accessToken: string;
  expiresIn?: number;
  refreshToken?: string;
  selectedCalendarIds?: string[];
  userEmail?: string;
}

interface CalendarContextValue {
  mode: SyncMode;
  isGoogleConnected: boolean;
  hasRefreshToken: boolean;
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
  isPairingModalOpen: boolean;
  setIsPairingModalOpen: (open: boolean) => void;
  completeSmartphonePairing: (payload: SmartphonePairingResult) => Promise<void>;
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
  const [refreshToken, setRefreshToken] = useState<string | null>(() => getStoredRefreshToken());

  const [mode, setMode] = useState<SyncMode>(() => {
    if (getStoredToken() || getStoredRefreshToken()) return 'google';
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
  const [isPairingModalOpen, setIsPairingModalOpen] = useState<boolean>(false);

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

  /** Ensures we have a fresh access token, silently refreshing via Vercel API if needed. */
  const resolveValidToken = useCallback(
    async (explicitToken?: string | null): Promise<string | null> => {
      if (explicitToken) return explicitToken;
      const stored = getStoredToken();
      if (stored) return stored;

      const currentRefresh = refreshToken || getStoredRefreshToken();
      if (!currentRefresh) return null;

      try {
        const refreshed = await refreshGoogleAccessToken(currentRefresh);
        storeToken(refreshed.accessToken, refreshed.expiresIn);
        setAccessToken(refreshed.accessToken);
        return refreshed.accessToken;
      } catch {
        return null;
      }
    },
    [refreshToken]
  );

  const loadGoogleData = useCallback(
    async (
      tokenInput: string | null,
      anchorDate: Date,
      forceRefreshCalendars = false,
      preferredCalendarIds?: string[]
    ) => {
      setIsLoading(true);
      setError(null);
      try {
        let token = await resolveValidToken(tokenInput);
        if (!token) {
          throw new Error('Sessione Google scaduta. Ricollega da Smartphone.');
        }

        const runFetch = async (activeToken: string) => {
          let activeCals = calendars;
          let activeSelectedIds = preferredCalendarIds ?? selectedCalendarIds;

          if (
            forceRefreshCalendars ||
            mode !== 'google' ||
            calendars === DEMO_CALENDARS ||
            Boolean(preferredCalendarIds)
          ) {
            const [fetchedCals, profile] = await Promise.all([
              fetchGoogleCalendars(activeToken),
              fetchGoogleUserProfile(activeToken),
            ]);
            activeCals = fetchedCals;
            setCalendars(fetchedCals);
            if (profile) setUserProfile(profile);

            const savedIds =
              preferredCalendarIds && preferredCalendarIds.length > 0
                ? preferredCalendarIds
                : getStoredSelectedCalendarIds('google');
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

          const fetchedEvents = await fetchGoogleEvents(
            activeToken,
            calsToFetch,
            timeMin,
            timeMax
          );
          setGoogleEvents(fetchedEvents);
          setLastSyncedAt(new Date());
          fetchedRangeKeyRef.current = `${anchorDate.getFullYear()}-${anchorDate.getMonth()}|${activeSelectedIds.join(',')}`;
        };

        try {
          await runFetch(token);
        } catch (firstErr) {
          const msg = firstErr instanceof Error ? firstErr.message : '';
          const rt = refreshToken || getStoredRefreshToken();
          if (msg.includes('scaduta') && rt) {
            const refreshed = await refreshGoogleAccessToken(rt);
            storeToken(refreshed.accessToken, refreshed.expiresIn);
            setAccessToken(refreshed.accessToken);
            token = refreshed.accessToken;
            await runFetch(token);
          } else {
            throw firstErr;
          }
        }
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
    [calendars, mode, refreshToken, resolveValidToken, selectedCalendarIds]
  );

  // Auto-hydrate public Google Client ID from Vercel server env (supports GOOGLE_CLIENT_ID without VITE_ prefix)
  useEffect(() => {
    if (clientId) return;
    void getServerOAuthCapabilities().then((caps) => {
      if (caps.clientId) {
        setClientIdState(caps.clientId);
      }
    });
  }, [clientId]);

  // Initial load:
  // 1) If glasses scanned a QR code (?claim=XXXXXX), claim the one-time session immediately!
  // 2) Otherwise load existing Google session if stored.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const claimCode = params.get('claim')?.trim();

    if (claimCode) {
      params.delete('claim');
      const nextQuery = params.toString();
      window.history.replaceState(
        null,
        document.title,
        `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
      );

      setIsLoading(true);
      void (async () => {
        try {
          const result = await pollPairingCode(claimCode);
          if (result.status === 'completed' && result.accessToken) {
            await completeSmartphonePairing({
              accessToken: result.accessToken,
              expiresIn: result.expiresIn,
              refreshToken: result.refreshToken,
              selectedCalendarIds: result.selectedCalendarIds,
              userEmail: result.userEmail,
            });
            setActiveTab(0);
          } else {
            const msg = result.error || 'QR Code scaduto o già usato. Generane uno nuovo dal telefono.';
            setError(msg);
            Toast.show('QR Code scaduto', 'Generane uno nuovo dal telefono', circleInfoOutline);
            setIsLoading(false);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Errore lettura QR Code';
          setError(msg);
          Toast.show(msg, undefined, circleInfoOutline);
          setIsLoading(false);
        }
      })();
      return;
    }

    if ((accessToken || refreshToken) && mode === 'google') {
      void loadGoogleData(accessToken, selectedDate, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch when selected month or chosen Google calendars change
  useEffect(() => {
    if (mode !== 'google' || (!accessToken && !refreshToken)) return;
    if (calendars === DEMO_CALENDARS) return;

    const rangeKey = `${selectedDate.getFullYear()}-${selectedDate.getMonth()}|${selectedCalendarIds.join(',')}`;
    if (rangeKey === fetchedRangeKeyRef.current) return;

    void loadGoogleData(accessToken, selectedDate, false);
  }, [mode, accessToken, refreshToken, selectedDate, selectedCalendarIds, calendars, loadGoogleData]);

  const completeSmartphonePairing = useCallback(
    async (payload: SmartphonePairingResult) => {
      storeToken(payload.accessToken, payload.expiresIn ?? 3600);
      setAccessToken(payload.accessToken);

      if (payload.refreshToken) {
        storeRefreshToken(payload.refreshToken);
        setRefreshToken(payload.refreshToken);
      }

      if (payload.userEmail) {
        setUserProfile({ email: payload.userEmail });
      }

      if (payload.selectedCalendarIds && payload.selectedCalendarIds.length > 0) {
        saveSelectedCalendarIds('google', payload.selectedCalendarIds);
      }

      setMode('google');
      saveSyncMode('google');
      setIsPairingModalOpen(false);
      fetchedRangeKeyRef.current = '';

      await loadGoogleData(
        payload.accessToken,
        selectedDate,
        true,
        payload.selectedCalendarIds
      );
      Toast.show(
        'Collegato da Smartphone',
        payload.refreshToken ? 'Sessione permanente attiva' : 'Google Calendar sincronizzato',
        calendarBadgeCheckFilled
      );
    },
    [loadGoogleData, selectedDate]
  );

  const connectGoogle = useCallback(
    async (useRedirect = false) => {
      if (!clientId.trim()) {
        setError('Inserisci il Google OAuth Client ID o usa "Da Smartphone".');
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
    setRefreshToken(null);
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
    if (mode === 'google' && (accessToken || refreshToken)) {
      fetchedRangeKeyRef.current = '';
      await loadGoogleData(accessToken, selectedDate, true);
      Toast.show('Calendari sincronizzati', undefined, arrowsSyncCloudOutline);
    } else {
      setLastSyncedAt(new Date());
      Toast.show('Agenda Demo aggiornata', undefined, arrowsSyncCloudOutline);
    }
  }, [mode, accessToken, refreshToken, loadGoogleData, selectedDate]);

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
      isGoogleConnected: mode === 'google' && Boolean(accessToken || refreshToken),
      hasRefreshToken: Boolean(refreshToken),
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
      isPairingModalOpen,
      setIsPairingModalOpen,
      completeSmartphonePairing,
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
      refreshToken,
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
      isPairingModalOpen,
      completeSmartphonePairing,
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
