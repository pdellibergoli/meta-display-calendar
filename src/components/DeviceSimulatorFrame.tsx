import React, { useEffect, useState } from 'react';

interface DeviceSimulatorFrameProps {
  children: React.ReactNode;
}

/**
 * On actual Meta Ray-Ban Display glasses (viewport <= 660px or ?device=glasses),
 * renders full-bleed 600x600 with zero extra chrome.
 * On desktop browsers, presents a clean 600x600 Meta Ray-Ban Display HUD preview
 * with an optional additive-lens background toggle and Neural Band / keyboard hint.
 */
export const DeviceSimulatorFrame: React.FC<DeviceSimulatorFrameProps> = ({ children }) => {
  const [isDesktopPreview, setIsDesktopPreview] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('device') === 'glasses') return false;
    return window.innerWidth > 680 && window.innerHeight > 680;
  });

  const [lensOverlayMode, setLensOverlayMode] = useState<'pure' | 'ar'>('pure');

  useEffect(() => {
    const onResize = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('device') === 'glasses') {
        setIsDesktopPreview(false);
        return;
      }
      setIsDesktopPreview(window.innerWidth > 680 && window.innerHeight > 680);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!isDesktopPreview) {
    return <div className="mrbd-glasses-native-root">{children}</div>;
  }

  return (
    <div className="sim-shell">
      <div className="sim-top-bar">
        <div className="sim-brand">
          <img
            src="/icons/icon-meta.svg"
            alt="Calendario"
            width={26}
            height={26}
            style={{ borderRadius: 7, display: 'block' }}
          />
          <span className="sim-brand-title">Calendario • Meta Ray-Ban Display</span>
          <span className="sim-badge">600 × 600 HUD</span>
        </div>

        <div className="sim-controls">
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setLensOverlayMode((m) => (m === 'pure' ? 'ar' : 'pure'))}
            className={`sim-pill-btn ${lensOverlayMode === 'ar' ? 'is-active' : ''}`}
          >
            {lensOverlayMode === 'pure' ? 'Sfondo Nero Additivo' : 'Simulazione Lente AR'}
          </button>
        </div>
      </div>

      <div className={`sim-device-bezel ${lensOverlayMode === 'ar' ? 'is-ar' : ''}`}>
        {lensOverlayMode === 'ar' && <div className="sim-ar-backdrop" aria-hidden="true" />}
        <div className={`sim-viewport ${lensOverlayMode === 'ar' ? 'is-additive' : ''}`}>
          {children}
        </div>
      </div>

      <div className="sim-hints">
        <span>
          <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> Swipe / Neural Band
        </span>
        <span>
          <kbd>Enter</kbd> Pinch / Seleziona
        </span>
        <span>
          <kbd>Esc</kbd> Indietro / Home
        </span>
      </div>
    </div>
  );
};
