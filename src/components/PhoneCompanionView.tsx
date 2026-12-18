import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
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
  createQrClaimSession,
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

  // QR Code (Phone -> Glasses scan) state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrClaimUrl, setQrClaimUrl] = useState<string | null>(null);
  const [qrFormattedCode, setQrFormattedCode] = useState<string | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState<number>(0);
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(false);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);

  // Alternative 6-char code (Glasses -> Phone) state
  const [pairCode, setPairCode] = useState<string>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('pair') || '';
    return formatCodeInput(fromUrl);
  });
  const [showManualCode, setShowManualCode] = useState<boolean>(() =>
    Boolean(new URLSearchParams(window.location.search).get('pair'))
  );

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
        JSON.stringify({
          accessToken: token,
          expiresIn: exp,
          refreshToken: rt,
        } satisfies SavedPhoneDraft)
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
      if (caps.clientId && !getSavedClientId()) {
        setClientIdState(caps.clientId);
      }

      const authCode = consumeOAuthCodeFromQuery();
      if (authCode) {
        if (authCode.state) {
          setPairCode(formatCodeInput(authCode.state));
          setShowManualCode(true);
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

      const hashToken = consumeOAuthRedirectHash();
      if (hashToken) {
        await loadAccountAndCalendars(hashToken.accessToken, hashToken.expiresIn);
        return;
      }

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

  // Countdown timer for active QR code
  useEffect(() => {
    if (qrSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setQrSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [qrSecondsLeft]);

  const invalidateQr = () => {
    setQrDataUrl(null);
    setQrClaimUrl(null);
    setQrFormattedCode(null);
    setQrSecondsLeft(0);
  };

  const handleGoogleLogin = async () => {
    setError(null);
    const activeClientId = clientId.trim();
    if (!activeClientId) {
      setShowClientIdBox(true);
      setError('Configura VITE_GOOGLE_CLIENT_ID su Vercel (oppure incollalo qui sotto).');
      return;
    }

    saveClientId(activeClientId);

    if (serverOAuthEnabled) {
      const redirectUri = `${window.location.origin}/phone`;
      const cleanPairState = pairCode.replace(/[^A-Z0-9]/g, '');
      const url = buildGoogleAuthCodeUrl(activeClientId, redirectUri, cleanPairState || undefined);
      window.location.assign(url);
      return;
    }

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
    invalidateQr();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerateQr = async () => {
    if (!accessToken) {
      setError('Accedi prima con Google al Passo 1.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Seleziona almeno un calendario da mostrare sugli occhiali.');
      return;
    }

    setIsGeneratingQr(true);
    setError(null);
    setCopiedNotice(false);
    try {
      const created = await createQrClaimSession({
        accessToken,
        expiresIn,
        refreshToken,
        selectedCalendarIds: selectedIds,
        userEmail: userProfile?.email,
      });

      const claimUrl = `${window.location.origin}/?claim=${created.code}`;
      const dataUrl = await QRCode.toDataURL(claimUrl, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });

      setQrClaimUrl(claimUrl);
      setQrDataUrl(dataUrl);
      setQrFormattedCode(created.formattedCode);
      setQrSecondsLeft(created.expiresInSeconds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile generare il QR Code');
    } finally {
      setIsGeneratingQr(false);
    }
  };

  const handleCopyClaimLink = async () => {
    if (!qrClaimUrl) return;
    try {
      await navigator.clipboard.writeText(qrClaimUrl);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleShareClaimLink = async () => {
    if (!qrClaimUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: 'Calendario Meta Ray-Ban Display',
        text: 'Apri questo link sui tuoi Meta Ray-Ban Display per collegare Google Calendar:',
        url: qrClaimUrl,
      });
    } catch {
      // User cancelled share sheet
    }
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

  const qrMins = Math.floor(qrSecondsLeft / 60);
  const qrSecs = String(qrSecondsLeft % 60).padStart(2, '0');

  return (
    <div className="phone-shell">
      <div className="phone-container">
        <header className="phone-header">
          <div className="phone-header-top">
            <img
              src="/icons/icon-meta.svg"
              alt="Calendario Meta Display"
              width={48}
              height={48}
              style={{ borderRadius: 13, display: 'block', flexShrink: 0 }}
            />
            <div className="phone-badge">
              <span className="sim-led" />
              <span>Meta Ray-Ban Display • Companion</span>
            </div>
          </div>
          <h1>Collega Google Calendar</h1>
          <p>
            Accedi con Google sul telefono, scegli i calendari e genera il{' '}
            <strong>QR Code</strong> da inquadrare con gli occhiali.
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
                      invalidateQr();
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
                      onClick={() => {
                        invalidateQr();
                        setSelectedIds(calendars.map((c) => c.id));
                      }}
                    >
                      Tutti
                    </button>
                    <button
                      type="button"
                      className="phone-chip-btn"
                      onClick={() => {
                        const primary = calendars.find((c) => c.primary) ?? calendars[0];
                        if (primary) {
                          invalidateQr();
                          setSelectedIds([primary.id]);
                        }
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

            {/* STEP 3: Generate QR Code for Glasses to scan */}
            <section className="phone-card">
              <div className="phone-step-title">
                <span className={`phone-step-num ${qrDataUrl ? 'is-done' : ''}`}>
                  {accessToken ? '3' : '2'}
                </span>
                <div>
                  <h2>QR Code per gli occhiali</h2>
                  <span className="phone-muted">
                    Inquadra il QR con i Meta Ray-Ban Display per aprire il calendario già connesso
                  </span>
                </div>
              </div>

              {qrDataUrl && qrSecondsLeft > 0 ? (
                <div className="phone-qr-panel">
                  <div className="phone-qr-frame">
                    <img
                      src={qrDataUrl}
                      alt="QR Code per collegare i Meta Ray-Ban Display"
                      className="phone-qr-img"
                    />
                  </div>

                  <div className="phone-qr-meta">
                    <span className="phone-qr-pill">
                      Codice {qrFormattedCode} • scade tra {qrMins}:{qrSecs}
                    </span>
                    <span className="phone-muted">
                      Link monouso sicuro: il token Google non è nell&apos;URL
                    </span>
                  </div>

                  <div className="phone-qr-actions">
                    <button
                      type="button"
                      className="phone-btn secondary"
                      onClick={() => void handleCopyClaimLink()}
                    >
                      {copiedNotice ? 'Link copiato ✓' : 'Copia link'}
                    </button>
                    {typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button
                        type="button"
                        className="phone-btn secondary"
                        onClick={() => void handleShareClaimLink()}
                      >
                        Condividi
                      </button>
                    )}
                    <button
                      type="button"
                      className="phone-btn ghost"
                      disabled={isGeneratingQr}
                      onClick={() => void handleGenerateQr()}
                    >
                      Rigenera
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="phone-btn primary"
                  disabled={!accessToken || isGeneratingQr || selectedIds.length === 0}
                  onClick={() => void handleGenerateQr()}
                >
                  {isGeneratingQr
                    ? 'Generazione QR Code...'
                    : qrDataUrl && qrSecondsLeft === 0
                      ? 'QR scaduto — Genera nuovo QR Code'
                      : 'Genera QR Code per gli occhiali'}
                </button>
              )}

              {/* Optional alternative: manual 6-char code if glasses already show one */}
              <button
                type="button"
                className="phone-link-btn"
                onClick={() => setShowManualCode((v) => !v)}
              >
                {showManualCode
                  ? 'Nascondi inserimento codice manuale'
                  : 'Oppure inserisci un codice mostrato sugli occhiali'}
              </button>

              {showManualCode && (
                <form
                  className="phone-manual-code-form"
                  onSubmit={(e) => void handleSendToGlasses(e)}
                >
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
                    className="phone-btn secondary"
                    disabled={
                      isSending ||
                      !accessToken ||
                      pairCode.replace(/[^A-Z0-9]/g, '').length !== 6
                    }
                  >
                    {isSending ? 'Invio agli occhiali...' : 'Invia codice agli occhiali'}
                  </button>
                </form>
              )}
            </section>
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
