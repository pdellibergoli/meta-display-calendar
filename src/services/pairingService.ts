export interface CreatedPairingCode {
  code: string;
  formattedCode: string;
  expiresInSeconds: number;
  storageMode: 'redis' | 'memory';
}

export interface PairingPollResult {
  status: 'pending' | 'completed' | 'expired';
  accessToken?: string;
  expiresIn?: number;
  refreshToken?: string;
  selectedCalendarIds?: string[];
  userEmail?: string;
  error?: string;
}

export interface ServerOAuthCapabilities {
  clientIdConfigured: boolean;
  serverOAuthEnabled: boolean;
  clientId?: string;
}

async function safeReadJson<T>(res: Response): Promise<T & { error?: string }> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    return {
      error: text?.trim()
        ? `Errore server (${res.status}): ${text.trim().slice(0, 120)}`
        : `Errore server (${res.status})`,
    } as T & { error?: string };
  }
}

export async function createPairingCode(): Promise<CreatedPairingCode> {
  const res = await fetch('/api/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create' }),
  });

  const data = await safeReadJson<Partial<CreatedPairingCode>>(res);
  if (!res.ok || !data.code) {
    throw new Error(data.error || 'Impossibile generare il codice di collegamento');
  }
  return {
    code: data.code,
    formattedCode: data.formattedCode || `${data.code.slice(0, 3)}-${data.code.slice(3)}`,
    expiresInSeconds: data.expiresInSeconds ?? 300,
    storageMode: data.storageMode === 'redis' ? 'redis' : 'memory',
  };
}

export async function createQrClaimSession(payload: {
  accessToken: string;
  expiresIn?: number;
  refreshToken?: string;
  selectedCalendarIds: string[];
  userEmail?: string;
}): Promise<CreatedPairingCode> {
  const res = await fetch('/api/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'create_claim',
      ...payload,
    }),
  });

  const data = await safeReadJson<Partial<CreatedPairingCode>>(res);
  if (!res.ok || !data.code) {
    throw new Error(data.error || 'Impossibile generare il QR Code');
  }
  return {
    code: data.code,
    formattedCode: data.formattedCode || `${data.code.slice(0, 3)}-${data.code.slice(3)}`,
    expiresInSeconds: data.expiresInSeconds ?? 300,
    storageMode: data.storageMode === 'redis' ? 'redis' : 'memory',
  };
}

export async function pollPairingCode(code: string): Promise<PairingPollResult> {
  const res = await fetch(`/api/pair?code=${encodeURIComponent(code)}`, {
    cache: 'no-store',
  });
  const data = await safeReadJson<PairingPollResult>(res);
  if (res.status === 404) {
    return { status: 'expired', error: data.error };
  }
  if (!res.ok) {
    throw new Error(data.error || 'Errore verifica codice');
  }
  return data;
}

export async function completePairingOnServer(payload: {
  code: string;
  accessToken: string;
  expiresIn?: number;
  refreshToken?: string;
  selectedCalendarIds: string[];
  userEmail?: string;
}): Promise<void> {
  const res = await fetch('/api/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'complete',
      ...payload,
    }),
  });
  const data = await safeReadJson<{ ok?: boolean }>(res);
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Collegamento non riuscito. Verifica il codice.');
  }
}

export async function getServerOAuthCapabilities(): Promise<ServerOAuthCapabilities> {
  try {
    const res = await fetch('/api/google-auth', { cache: 'no-store' });
    if (!res.ok) return { clientIdConfigured: false, serverOAuthEnabled: false };
    return await safeReadJson<ServerOAuthCapabilities>(res);
  } catch {
    return { clientIdConfigured: false, serverOAuthEnabled: false };
  }
}

export async function exchangeGoogleAuthCode(
  code: string,
  redirectUri: string
): Promise<{ accessToken: string; expiresIn: number; refreshToken?: string }> {
  const res = await fetch('/api/google-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'exchange',
      code,
      redirectUri,
    }),
  });
  const data = await safeReadJson<{
    accessToken?: string;
    expiresIn?: number;
    refreshToken?: string;
  }>(res);
  if (!res.ok || !data.accessToken) {
    throw new Error(data.error || 'Scambio autorizzazione Google fallito');
  }
  return {
    accessToken: data.accessToken,
    expiresIn: data.expiresIn ?? 3600,
    refreshToken: data.refreshToken,
  };
}

export async function refreshGoogleAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresIn: number }> {
  const res = await fetch('/api/google-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'refresh',
      refreshToken,
    }),
  });
  const data = await safeReadJson<{
    accessToken?: string;
    expiresIn?: number;
  }>(res);
  if (!res.ok || !data.accessToken) {
    throw new Error(data.error || 'Rinnovo automatico sessione fallito');
  }
  return {
    accessToken: data.accessToken,
    expiresIn: data.expiresIn ?? 3600,
  };
}
