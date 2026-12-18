import React, { useEffect, useState } from 'react';
import type { GoogleCalendarInfo, GoogleUserProfile } from '../types/calendar';
import {
  buildGoogleAuthCodeUrl,
  consumeOAuthCodeFromQuery,
  consumeOAuthRedirectHash,
  fetchGoogleCalendars,
  fetchGoogleUserProfile,
  getSavedClientId,
  requestGoogleAccessToken,
  saveClientId,
} from '../services/googleCalendar';
import {
  completePairingOnServer,
  exchangeGoogleAuthCode,
  getServerOAuthCapabilities,
} from '../services/pairingService';

const PHONE_SESSION_STORAGE = 'mrbd_phone_oauth_draft';

interface SavedPhoneDraft {
  accessToken: string;
  expiresIn?: number;
  refreshToken?: string;
}

function formatCodeInput(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
}

export const PhoneCompanionView: React.FC = () => {
  const [clientId, setClientIdState] = useState<string>(() => getSavedClientId());
  const [showClientIdBox, setShowClientIdBox] = useState(false);
  const [serverOAuthEnabled, setServerOAuthEnabled] = useState(false);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [expiresIn, setExpiresIn] = useState<number>(3600);
  const [refreshToken, setRefreshToken] = useState<string | undefined>(undefined);
  const [userProfile, setUserProfile] = useState<GoogleUserProfile | null>(null);

  const [calendars, setCalendars] = useState<GoogleCalendarInfo[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [pairCode, setPairCode] = useState<string>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('pair') || '';
    return formatCodeInput(fromUrl);
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pairedSuccess, setPairedSuccess] = useState(false);

  const loadAccountAndCalendars = async (token: string, exp = 3600, rt?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const [cals, profile] = await Promise.all([
        fetchGoogleCalendars(token),
        fetchGoogleUserProfile(token),
      ]);
      setAccessToken(token);
      setExpiresIn(exp);
      setRefreshToken(rt);
      setUserProfile(profile);
      setCalendars(cals);

      const primary = cals.find((c) => c.primary);
      setSelectedIds(primary ? [primary.id] : cals.slice(0, 3).map((c) => c.id));

      sessionStorage.setItem(
        PHONE_SESSION_STORAGE,
        JSON.stringify({ accessToken: token, expiresIn: exp, refreshToken: rt } satisfies SavedPhoneDraft)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento calendari Google');
    } finally {
      setIsLoading(false);
    }
  };

  // Detect Vercel server OAuth capability & complete any returning OAuth redirect
  useEffect(() => {
    let active = true;
    void (async () => {
      const caps = await getServerOAuthCapabilities();
      if (!active) return;
      setServerOAuthEnabled(caps.serverOAuthEnabled);

      // 1. Check for OAuth Authorization Code (?code=...) from permanent login flow
      const authCode = consumeOAuthCodeFromQuery();
      if (authCode) {
        if (authCode.state) {
          setPairCode(formatCodeInput(authCode.state));
        }
        setIsLoading(true);
        try {
          const redirectUri = `${window.location.origin}/phone`;
          const exchanged = await exchangeGoogleAuthCode(authCode.code, redirectUri);
          if (!active) return;
          await loadAccountAndCalendars(
            exchanged.accessToken,
            exchanged.expiresIn,
            exchanged.refreshToken
          );
        } catch (err) {
          if (active) {
            setError(err instanceof Error ? err.message : 'Login Google non completato');
            setIsLoading(false);
          }
        }
        return;
      }

      // 2. Check for implicit token hash fallback (#access_token=...)
      const hashToken = consumeOAuthRedirectHash();
      if (hashToken) {
        await loadAccountAndCalendars(hashToken.accessToken, hashToken.expiresIn);
        return;
      }

      // 3. Restore in-tab session if user refreshed the companion page
      try {
        const rawDraft = sessionStorage.getItem(PHONE_SESSION_STORAGE);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft) as SavedPhoneDraft;
          if (draft.accessToken) {
            await loadAccountAndCalendars(
              draft.accessToken,
              draft.expiresIn ?? 3600,
              draft.refreshToken
            );
          }
        }
      } catch {
        // Ignore stale draft
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleGoogleLogin = async () => {
    setError(null);
    const activeClientId = clientId.trim();
    if (!activeClientId) {
      setShowClientIdBox(true);
      setError('Configura VITE_GOOGLE_CLIENT_ID su Vercel (oppure incollalo qui sotto).');
      return;
    }

    saveClientId(activeClientId);

    // Prefer permanent Authorization Code flow when GOOGLE_CLIENT_SECRET is set on Vercel
    if (serverOAuthEnabled) {
      const redirectUri = `${window.location.origin}/phone`;
      const cleanPairState = pairCode.replace(/[^A-Z0-9]/g, '');
      const url = buildGoogleAuthCodeUrl(activeClientId, redirectUri, cleanPairState || undefined);
      window.location.assign(url);
      return;
    }

    // Fallback: Client-side Google Identity Services (works with only VITE_GOOGLE_CLIENT_ID)
    setIsLoading(true);
    try {
      const token = await requestGoogleAccessToken(activeClientId, { useRedirect: false });
      await loadAccountAndCalendars(token, 3600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Accesso Google annullato');
      setIsLoading(false);
    }
  };

  const toggleCal = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSendToGlasses = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      setError('Accedi prima con Google al Passo 1.');
      return;
    }
    const cleanCode = pairCode.replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length !== 6) {
      setError('Inserisci il codice completo di 6 caratteri mostrato sugli occhiali.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Seleziona almeno un calendario da mostrare sugli occhiali.');
      return;
    }

    setIsSending(true);
    setError(null);
    try {
      await completePairingOnServer({
        code: cleanCode,
        accessToken,
        expiresIn,
        refreshToken,
        selectedCalendarIds: selectedIds,
        userEmail: userProfile?.email,
      });
      setPairedSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Collegamento non riuscito');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="phone-shell">
      <div className="phone-container">
        <header className="phone-header">
          <div className="phone-badge">
            <span className="sim-led" />
            <span>Meta Ray-Ban Display • Companion</span>
          </div>
          <h1>Collega Google Calendar</h1>
          <p>
            Accedi con Google dal telefono, scegli i tuoi calendari e inviali subito agli occhiali.
          </p>
        </header>

        {error && <div className="phone-alert is-error">{error}</div>}

        {pairedSuccess ? (
          <section className="phone-card phone-success-card">
            <div className="phone-success-icon">✓</div>
            <h2>Occhiali collegati!</h2>
            <p>
              I tuoi <strong>{selectedIds.length} calendari</strong> sono stati inviati ai Meta
              Ray-Ban Display
              {refreshToken ? ' con rinnovo automatico permanente.' : '.'}
            </p>
            <p className="phone-muted">
              Puoi chiudere questa pagina sul telefono e guardare subito i tuoi impegni sugli
              occhiali.
            </p>
            <button
              type="button"
              className="phone-btn secondary"
              onClick={() => {
                setPairedSuccess(false);
                setPairCode('');
              }}
            >
              Collega un altro dispositivo
            </button>
          </section>
        ) : (
          <>
            {/* STEP 1: Google Sign-In */}
            <section className="phone-card">
              <div className="phone-step-title">
                <span className={`phone-step-num ${accessToken ? 'is-done' : ''}`}>
                  {accessToken ? '✓' : '1'}
                </span>
                <div>
                  <h2>Account Google</h2>
                  <span className="phone-muted">
                    {serverOAuthEnabled
                      ? 'Login permanente attivo (auto-rinnovo)'
                      : 'Accesso rapido OAuth 2.0'}
                  </span>
                </div>
              </div>

              {accessToken ? (
                <div className="phone-connected-row">
                  <div>
                    <div className="phone-email">{userProfile?.email || 'Account connesso'}</div>
                    <div className="phone-muted">
                      {calendars.length} calendari trovati nel profilo
                    </div>
                  </div>
                  <button
                    type="button"
                    className="phone-btn ghost"
                    onClick={() => {
                      sessionStorage.removeItem(PHONE_SESSION_STORAGE);
                      setAccessToken(null);
                      setRefreshToken(undefined);
                      setCalendars([]);
                      setSelectedIds([]);
                      setUserProfile(null);
                    }}
                  >
                    Cambia
                  </button>
                </div>
              ) : (
                <div className="phone-actions-col">
                  <button
                    type="button"
                    className="phone-btn primary"
                    disabled={isLoading}
                    onClick={() => void handleGoogleLogin()}
                  >
                    {isLoading ? 'Connessione in corso...' : 'Accedi con Google'}
                  </button>

                  {!clientId && (
                    <button
                      type="button"
                      className="phone-link-btn"
                      onClick={() => setShowClientIdBox((v) => !v)}
                    >
                      {showClientIdBox ? 'Nascondi Client ID' : 'Configura Client ID manualmente'}
                    </button>
                  )}

                  {showClientIdBox && (
                    <div className="phone-clientid-box">
                      <label htmlFor="phone-client-id">Google OAuth Client ID</label>
                      <input
                        id="phone-client-id"
                        type="text"
                        value={clientId}
                        onChange={(e) => {
                          setClientIdState(e.target.value);
                          saveClientId(e.target.value);
                        }}
                        placeholder="xxxxx.apps.googleusercontent.com"
                      />
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* STEP 2: Pick Google Calendars */}
            {accessToken && (
              <section className="phone-card">
                <div className="phone-step-header-row">
                  <div className="phone-step-title">
                    <span className="phone-step-num">2</span>
                    <div>
                      <h2>Scegli i calendari</h2>
                      <span className="phone-muted">
                        {selectedIds.length} di {calendars.length} selezionati
                      </span>
                    </div>
                  </div>
                  <div className="phone-mini-actions">
                    <button
                      type="button"
                      className="phone-chip-btn"
                      onClick={() => setSelectedIds(calendars.map((c) => c.id))}
                    >
                      Tutti
                    </button>
                    <button
                      type="button"
                      className="phone-chip-btn"
                      onClick={() => {
                        const primary = calendars.find((c) => c.primary) ?? calendars[0];
                        if (primary) setSelectedIds([primary.id]);
                      }}
                    >
                      Principale
                    </button>
                  </div>
                </div>

                <div className="phone-cal-list">
                  {calendars.map((cal) => {
                    const checked = selectedIds.includes(cal.id);
                    return (
                      <label key={cal.id} className={`phone-cal-item ${checked ? 'is-checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCal(cal.id)}
                        />
                        <span
                          className="phone-cal-dot"
                          style={{ backgroundColor: cal.backgroundColor }}
                        />
                        <span className="phone-cal-info">
                          <span className="phone-cal-name">{cal.summary}</span>
                          <span className="phone-cal-role">
                            {cal.primary
                              ? 'Calendario principale'
                              : cal.accessRole === 'reader'
                                ? 'Sola lettura'
                                : 'Condiviso / Personale'}
                          </span>
                        </span>
                        <span className={`phone-toggle ${checked ? 'is-on' : ''}`} />
                      </label>
                    );
                  })}
                </div>
              </section>
            )}

            {/* STEP 3: Enter 6-char code shown on glasses */}
            <form className="phone-card" onSubmit={(e) => void handleSendToGlasses(e)}>
              <div className="phone-step-title">
                <span className="phone-step-num">{accessToken ? '3' : '2'}</span>
                <div>
                  <h2>Codice sugli occhiali</h2>
                  <span className="phone-muted">
                    Apri Calendari → Da Smartphone sugli occhiali
                  </span>
                </div>
              </div>

              <input
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                size={8}
                maxLength={7}
                value={pairCode}
                onChange={(e) => setPairCode(formatCodeInput(e.target.value))}
                placeholder="K4M-82P"
                className="phone-code-input"
                aria-label="Codice di 6 caratteri mostrato sugli occhiali"
              />

              <button
                type="submit"
                className="phone-btn primary"
                disabled={isSending || !accessToken || pairCode.replace(/[^A-Z0-9]/g, '').length !== 6}
              >
                {isSending ? 'Invio agli occhiali...' : 'Collega agli occhiali'}
              </button>
            </form>
          </>
        )}

        <footer className="phone-footer">
          <a href="/" className="phone-link-btn">
            Apri vista occhiali (600×600)
          </a>
        </footer>
      </div>
    </div>
  );
};
