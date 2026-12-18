import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Button,
  ButtonGroup,
  ButtonGroupAlignment,
  CornerRadius,
  IconImage,
  IconTintColor,
  IndeterminateLoader,
  IndeterminateLoaderSize,
  MaterialLibrary,
  RoundedRectangleShapeProvider,
  StaticContainer,
  TextColor,
  TextStyle,
  TextView,
  useBackNavigation,
} from '@wearables-ui-toolkit/mrbd';
import {
  arrowLeftOutline,
  arrowsRefreshOutline,
  phoneBadgeArrowRightFilled,
} from '@wearables-ui-toolkit/icons';
import { useCalendar } from '../context/CalendarContext';
import { createPairingCode, pollPairingCode } from '../services/pairingService';

const panelShape = new RoundedRectangleShapeProvider(CornerRadius.MEDIUM);
const codeBoxShape = new RoundedRectangleShapeProvider(CornerRadius.SMALL);

export const GlassesPairingModal: React.FC = () => {
  const { isPairingModalOpen, setIsPairingModalOpen, completeSmartphonePairing } = useCalendar();

  const [code, setCode] = useState<string>('');
  const [formattedCode, setFormattedCode] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const completedRef = useRef(false);

  const startNewSession = useCallback(async () => {
    setIsCreating(true);
    setStatusError(null);
    completedRef.current = false;
    try {
      const created = await createPairingCode();
      setCode(created.code);
      setFormattedCode(created.formattedCode);
      setSecondsLeft(created.expiresInSeconds);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Impossibile creare il codice. Riprova.'
      );
    } finally {
      setIsCreating(false);
    }
  }, []);

  // Create a fresh pairing code whenever modal opens
  useEffect(() => {
    if (!isPairingModalOpen) {
      setCode('');
      setFormattedCode('');
      setStatusError(null);
      return;
    }
    void startNewSession();
  }, [isPairingModalOpen, startNewSession]);

  const isExpired = secondsLeft <= 0;

  // Countdown timer (runs continuously without recreating the interval every second)
  useEffect(() => {
    if (!isPairingModalOpen || !code || isExpired) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPairingModalOpen, code, isExpired]);

  // Poll /api/pair?code=... every 2 seconds until smartphone completes pairing
  useEffect(() => {
    if (!isPairingModalOpen || !code || isExpired) return;

    let cancelled = false;
    const poll = async () => {
      if (cancelled || completedRef.current) return;
      try {
        const result = await pollPairingCode(code);
        if (cancelled || completedRef.current) return;

        if (result.status === 'completed' && result.accessToken) {
          completedRef.current = true;
          await completeSmartphonePairing({
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            refreshToken: result.refreshToken,
            selectedCalendarIds: result.selectedCalendarIds,
            userEmail: result.userEmail,
          });
        } else if (result.status === 'expired') {
          setSecondsLeft(0);
          setStatusError('Codice scaduto. Generane uno nuovo.');
        }
      } catch {
        // Transient network hiccup — keep polling
      }
    };

    const interval = window.setInterval(() => {
      void poll();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isPairingModalOpen, code, isExpired, completeSmartphonePairing]);

  useBackNavigation(() => {
    if (isPairingModalOpen) {
      setIsPairingModalOpen(false);
      return true;
    }
    return false;
  });

  if (!isPairingModalOpen) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const phoneUrlDisplay = `${window.location.host}/phone`;

  return (
    <div
      className="mrbd-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Collega da Smartphone"
    >
      <StaticContainer
        material={MaterialLibrary.panel()}
        shapeProvider={panelShape}
        width="100%"
        contentStyle={{
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          textAlign: 'center',
        }}
      >
        <div className="mrbd-pair-header">
          <IconImage source={phoneBadgeArrowRightFilled} className="mrbd-pair-icon" />
          <TextView textStyle={TextStyle.HEADING2} textColor={TextColor.PRIMARY}>
            Collega da Smartphone
          </TextView>
        </div>

        <div className="mrbd-pair-url-block">
          <TextView textStyle={TextStyle.META2} textColor={TextColor.SECONDARY}>
            Apri sul telefono:
          </TextView>
          <TextView textStyle={TextStyle.BODY2_EMPHASIZED} textColor={TextColor.ACCENT}>
            {phoneUrlDisplay}
          </TextView>
        </div>

        {/* Big ultra-legible 6-character code box */}
        <StaticContainer
          material={MaterialLibrary.defaultStatic()}
          shapeProvider={codeBoxShape}
          width="100%"
          contentStyle={{
            padding: '18px 16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {isCreating ? (
            <IndeterminateLoader size={IndeterminateLoaderSize.LARGE} />
          ) : (
            <>
              <TextView textStyle={TextStyle.META3} textColor={TextColor.SECONDARY}>
                INSERISCI QUESTO CODICE SUL TELEFONO
              </TextView>
              <div className="mrbd-pair-code-digits" aria-live="polite">
                {formattedCode || '--- ---'}
              </div>
            </>
          )}
        </StaticContainer>

        {statusError ? (
          <div className="mrbd-error-banner" style={{ width: '100%' }}>
            <TextView textStyle={TextStyle.META2} textColor={TextColor.PRIMARY}>
              {statusError}
            </TextView>
          </div>
        ) : (
          <div className="mrbd-pair-waiting">
            {secondsLeft > 0 && <IndeterminateLoader size={IndeterminateLoaderSize.SMALL} />}
            <TextView textStyle={TextStyle.META2} textColor={TextColor.SECONDARY}>
              {secondsLeft > 0
                ? `In attesa dello smartphone • ${mins}:${secs}`
                : 'Codice scaduto'}
            </TextView>
          </div>
        )}

        <ButtonGroup alignment={ButtonGroupAlignment.CENTER}>
          <Button
            title="Nuovo codice"
            alwaysShowText
            icon={arrowsRefreshOutline}
            iconTintColor={IconTintColor.ACCENT}
            showLoader={isCreating}
            onClick={() => void startNewSession()}
          />
          <Button
            title="Chiudi"
            alwaysShowText
            icon={arrowLeftOutline}
            onClick={() => setIsPairingModalOpen(false)}
          />
        </ButtonGroup>
      </StaticContainer>
    </div>
  );
};
