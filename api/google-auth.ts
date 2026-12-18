/**
 * Server-side Google OAuth 2.0 helper for Vercel.
 * Enables permanent login (Refresh Tokens) when GOOGLE_CLIENT_SECRET is set on Vercel.
 * Never exposes GOOGLE_CLIENT_SECRET to the browser.
 */

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function getOAuthCredentials(): { clientId: string; clientSecret: string } {
  const clientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.VITE_GOOGLE_CLIENT_ID ||
    ''
  ).trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  return { clientId, clientSecret };
}

function parseBody(body: unknown): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof body === 'object') return body as Record<string, unknown>;
  return {};
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const { clientId, clientSecret } = getOAuthCredentials();

  if (req.method === 'GET') {
    res.status(200).json({
      clientIdConfigured: Boolean(clientId),
      serverOAuthEnabled: Boolean(clientId && clientSecret),
      clientId: clientId || undefined,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo non consentito' });
    return;
  }

  if (!clientId || !clientSecret) {
    res.status(501).json({
      error: 'GOOGLE_CLIENT_SECRET non configurato sul server Vercel.',
    });
    return;
  }

  const body = parseBody(req.body);
  const action = body.action;

  try {
    if (action === 'exchange') {
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';

      if (!code || !redirectUri) {
        res.status(400).json({ error: 'Parametri OAuth mancanti (code / redirectUri)' });
        return;
      }

      const params = new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      });

      const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = (await tokenRes.json()) as {
        access_token?: string;
        expires_in?: number;
        refresh_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !data.access_token) {
        res.status(400).json({
          error: data.error_description || data.error || 'Scambio codice Google fallito',
        });
        return;
      }

      res.status(200).json({
        accessToken: data.access_token,
        expiresIn: data.expires_in ?? 3600,
        refreshToken: data.refresh_token,
      });
      return;
    }

    if (action === 'refresh') {
      const refreshToken = typeof body.refreshToken === 'string' ? body.refreshToken.trim() : '';
      if (!refreshToken) {
        res.status(400).json({ error: 'Refresh token mancante' });
        return;
      }

      const params = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      });

      const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = (await tokenRes.json()) as {
        access_token?: string;
        expires_in?: number;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !data.access_token) {
        res.status(401).json({
          error: data.error_description || data.error || 'Rinnovo sessione Google fallito',
        });
        return;
      }

      res.status(200).json({
        accessToken: data.access_token,
        expiresIn: data.expires_in ?? 3600,
      });
      return;
    }

    res.status(400).json({ error: 'Azione OAuth non valida' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Errore OAuth lato server';
    res.status(500).json({ error: msg });
  }
}
