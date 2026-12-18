import type { CalendarEvent, GoogleCalendarInfo, GoogleUserProfile } from '../types/calendar';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ');

const STORAGE_KEYS = {
  CLIENT_ID: 'mrbd_cal_google_client_id',
  ACCESS_TOKEN: 'mrbd_cal_google_token',
  TOKEN_EXPIRY: 'mrbd_cal_google_token_expiry',
  REFRESH_TOKEN: 'mrbd_cal_google_refresh_token',
  SELECTED_CALS: 'mrbd_cal_selected_ids',
  SYNC_MODE: 'mrbd_cal_sync_mode',
} as const;

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (response: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function getSavedClientId(): string {
  const fromEnv = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim();
  const fromStorage = localStorage.getItem(STORAGE_KEYS.CLIENT_ID)?.trim();
  return fromStorage || fromEnv || '';
}

export function saveClientId(clientId: string): void {
  const trimmed = clientId.trim();
  if (trimmed) {
    localStorage.setItem(STORAGE_KEYS.CLIENT_ID, trimmed);
  } else {
    localStorage.removeItem(STORAGE_KEYS.CLIENT_ID);
  }
}

export function getStoredToken(): string | null {
  const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const expiryRaw = localStorage.getItem(STORAGE_KEYS.TOKEN_EXPIRY);
  if (!token || !expiryRaw) return null;
  const expiry = Number(expiryRaw);
  if (Number.isNaN(expiry) || Date.now() >= expiry - 60_000) {
    clearStoredToken();
    return null;
  }
  return token;
}

export function storeToken(accessToken: string, expiresInSeconds = 3600): void {
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
  localStorage.setItem(
    STORAGE_KEYS.TOKEN_EXPIRY,
    String(Date.now() + expiresInSeconds * 1000)
  );
}

export function clearStoredToken(): void {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.TOKEN_EXPIRY);
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)?.trim() || null;
}

export function storeRefreshToken(refreshToken: string | undefined): void {
  if (refreshToken && refreshToken.trim()) {
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken.trim());
  }
}

export function clearStoredRefreshToken(): void {
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
}

export function buildGoogleAuthCodeUrl(clientId: string, redirectUri: string, state?: string): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId.trim());
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', OAUTH_SCOPES);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent select_account');
  url.searchParams.set('include_granted_scopes', 'true');
  if (state) url.searchParams.set('state', state);
  return url.toString();
}

export function consumeOAuthCodeFromQuery(): { code: string; state?: string } | null {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  if (!code) return null;
  const state = params.get('state') || undefined;
  params.delete('code');
  params.delete('scope');
  params.delete('authuser');
  params.delete('prompt');
  params.delete('state');
  const nextQuery = params.toString();
  const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  window.history.replaceState(null, document.title, cleanUrl);
  return { code, state };
}

export function getStoredSelectedCalendarIds(mode: 'demo' | 'google'): string[] | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.SELECTED_CALS}_${mode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

export function saveSelectedCalendarIds(mode: 'demo' | 'google', ids: string[]): void {
  localStorage.setItem(`${STORAGE_KEYS.SELECTED_CALS}_${mode}`, JSON.stringify(ids));
}

export function getStoredSyncMode(): 'demo' | 'google' {
  const saved = localStorage.getItem(STORAGE_KEYS.SYNC_MODE);
  return saved === 'google' ? 'google' : 'demo';
}

export function saveSyncMode(mode: 'demo' | 'google'): void {
  localStorage.setItem(STORAGE_KEYS.SYNC_MODE, mode);
}

/**
 * Checks if Google OAuth redirected back with `#access_token=...` in URL hash
 * (fallback flow for webviews/glasses where popups may be restricted).
 */
export function consumeOAuthRedirectHash(): { accessToken: string; expiresIn: number } | null {
  const hash = window.location.hash;
  if (!hash || !hash.includes('access_token=')) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const expiresIn = Number(params.get('expires_in') || '3600');
  if (!accessToken) return null;

  // Clean token from URL bar
  window.history.replaceState(null, document.title, window.location.pathname + window.location.search);
  storeToken(accessToken, Number.isNaN(expiresIn) ? 3600 : expiresIn);
  return { accessToken, expiresIn: Number.isNaN(expiresIn) ? 3600 : expiresIn };
}

/**
 * Initiates Google OAuth 2.0 sign-in using Google Identity Services popup,
 * or full-page redirect when `useRedirect` is true (ideal for restricted webviews).
 */
export function requestGoogleAccessToken(
  clientId: string,
  options: { prompt?: string; useRedirect?: boolean } = {}
): Promise<string> {
  const trimmedId = clientId.trim();
  if (!trimmedId) {
    return Promise.reject(
      new Error('Inserisci prima un Google OAuth Client ID nelle impostazioni o in .env')
    );
  }

  if (options.useRedirect || !window.google?.accounts?.oauth2) {
    const redirectUri = `${window.location.origin}${window.location.pathname}`;
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', trimmedId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('scope', OAUTH_SCOPES);
    authUrl.searchParams.set('include_granted_scopes', 'true');
    if (options.prompt) {
      authUrl.searchParams.set('prompt', options.prompt);
    }
    window.location.assign(authUrl.toString());
    return new Promise(() => {
      // Navigating away
    });
  }

  return new Promise<string>((resolve, reject) => {
    try {
      const tokenClient = window.google!.accounts!.oauth2!.initTokenClient({
        client_id: trimmedId,
        scope: OAUTH_SCOPES,
        prompt: options.prompt ?? 'select_account',
        callback: (response) => {
          if (response.error || !response.access_token) {
            reject(
              new Error(
                response.error_description ||
                  response.error ||
                  'Autorizzazione Google non completata'
              )
            );
            return;
          }
          storeToken(response.access_token, response.expires_in ?? 3600);
          resolve(response.access_token);
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            reject(new Error('Finestra di accesso Google chiusa'));
          } else {
            reject(new Error(err?.message || 'Errore durante il login Google'));
          }
        },
      });
      tokenClient.requestAccessToken({ prompt: options.prompt ?? 'select_account' });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Impossibile avviare Google OAuth'));
    }
  });
}

export function revokeGoogleAccess(token: string | null): void {
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // Ignore revoke network errors
    }
  }
  clearStoredToken();
  clearStoredRefreshToken();
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile | null> {
  try {
    const res = await fetch(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: string; name?: string; picture?: string };
    if (!data.email) return null;
    return { email: data.email, name: data.name, picture: data.picture };
  } catch {
    return null;
  }
}

interface RawGoogleCalendarItem {
  id: string;
  summary?: string;
  summaryOverride?: string;
  description?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary?: boolean;
  accessRole?: string;
  timeZone?: string;
  deleted?: boolean;
  hidden?: boolean;
}

export async function fetchGoogleCalendars(accessToken: string): Promise<GoogleCalendarInfo[]> {
  const results: GoogleCalendarInfo[] = [];
  let pageToken: string | undefined;

  do {
    const url = new URL(`${CALENDAR_API_BASE}/users/me/calendarList`);
    url.searchParams.set('maxResults', '250');
    url.searchParams.set('showHidden', 'false');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      clearStoredToken();
      throw new Error('Sessione Google scaduta. Accedi nuovamente.');
    }
    if (!res.ok) {
      throw new Error(`Errore Google Calendar (${res.status})`);
    }

    const data = (await res.json()) as {
      items?: RawGoogleCalendarItem[];
      nextPageToken?: string;
    };

    for (const item of data.items ?? []) {
      if (item.deleted) continue;
      results.push({
        id: item.id,
        summary: item.summaryOverride || item.summary || 'Calendario senza nome',
        description: item.description,
        backgroundColor: item.backgroundColor || '#3B9EFF',
        foregroundColor: item.foregroundColor,
        primary: Boolean(item.primary),
        accessRole: item.accessRole,
        timeZone: item.timeZone,
      });
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  // Sort primary calendar first, then alphabetically
  return results.sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    return a.summary.localeCompare(b.summary, 'it');
  });
}

interface RawGoogleEventItem {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: 'confirmed' | 'tentative' | 'cancelled';
  htmlLink?: string;
  hangoutLink?: string;
  conferenceData?: {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

function parseGoogleDate(dateStr: string): Date {
  // YYYY-MM-DD should be parsed as local midnight, not UTC midnight
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function normalizeGoogleEvent(
  item: RawGoogleEventItem,
  cal: GoogleCalendarInfo
): CalendarEvent | null {
  if (item.status === 'cancelled' || !item.start || !item.end) return null;

  const isAllDay = Boolean(item.start.date && !item.start.dateTime);
  const start = isAllDay
    ? parseGoogleDate(item.start.date!)
    : new Date(item.start.dateTime!);
  const end = isAllDay
    ? parseGoogleDate(item.end.date!)
    : new Date(item.end.dateTime!);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const videoEntry = item.conferenceData?.entryPoints?.find(
    (ep) => ep.entryPointType === 'video' && ep.uri
  );

  return {
    id: `${cal.id}::${item.id}`,
    calendarId: cal.id,
    calendarName: cal.summary,
    calendarColor: cal.backgroundColor,
    title: item.summary?.trim() || '(Senza titolo)',
    description: item.description,
    location: item.location,
    start,
    end,
    allDay: isAllDay,
    meetingLink: item.hangoutLink || videoEntry?.uri,
    htmlLink: item.htmlLink,
    status: item.status ?? 'confirmed',
  };
}

export async function fetchGoogleEvents(
  accessToken: string,
  calendars: GoogleCalendarInfo[],
  timeMin: Date,
  timeMax: Date
): Promise<CalendarEvent[]> {
  if (calendars.length === 0) return [];

  const fetches = calendars.map(async (cal) => {
    const url = new URL(
      `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(cal.id)}/events`
    );
    url.searchParams.set('singleEvents', 'true');
    url.searchParams.set('orderBy', 'startTime');
    url.searchParams.set('maxResults', '250');
    url.searchParams.set('timeMin', timeMin.toISOString());
    url.searchParams.set('timeMax', timeMax.toISOString());

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      clearStoredToken();
      throw new Error('Sessione Google scaduta. Accedi nuovamente.');
    }
    if (!res.ok) {
      // Skip a single inaccessible calendar rather than failing everything
      return [] as CalendarEvent[];
    }

    const data = (await res.json()) as { items?: RawGoogleEventItem[] };
    const mapped: CalendarEvent[] = [];
    for (const raw of data.items ?? []) {
      const ev = normalizeGoogleEvent(raw, cal);
      if (ev) mapped.push(ev);
    }
    return mapped;
  });

  const allGroups = await Promise.all(fetches);
  return allGroups.flat().sort((a, b) => a.start.getTime() - b.start.getTime());
}
