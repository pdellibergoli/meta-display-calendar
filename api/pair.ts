import { randomBytes } from 'node:crypto';
import {
  deletePairingSession,
  getPairingSession,
  getStorageMode,
  setPairingSession,
} from './_lib/store';

// Excludes visually ambiguous characters (0, O, 1, I, L) for effortless reading on glasses
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const PENDING_TTL_SECONDS = 300; // 5 minutes
const COMPLETED_TTL_SECONDS = 120; // 2 minutes to be picked up by glasses

interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function generateCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function normalizeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

function formatCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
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

  try {
    if (req.method === 'GET') {
      const rawCode = Array.isArray(req.query?.code) ? req.query?.code[0] : req.query?.code;
      const code = normalizeCode(rawCode);
      if (code.length !== CODE_LENGTH) {
        res.status(400).json({ error: 'Codice non valido' });
        return;
      }

      const session = await getPairingSession(code);
      if (!session) {
        res.status(404).json({ status: 'expired', error: 'Codice scaduto o inesistente' });
        return;
      }

      if (session.status === 'pending') {
        res.status(200).json({
          status: 'pending',
          storageMode: getStorageMode(),
        });
        return;
      }

      // One-time consume: delete session immediately after glasses retrieve it
      await deletePairingSession(code);
      res.status(200).json({
        status: 'completed',
        accessToken: session.accessToken,
        expiresIn: session.expiresIn ?? 3600,
        refreshToken: session.refreshToken,
        selectedCalendarIds: session.selectedCalendarIds ?? [],
        userEmail: session.userEmail,
      });
      return;
    }

    if (req.method === 'POST') {
      const body = parseBody(req.body);
      const action = body.action;

      if (action === 'create') {
        const code = generateCode();
        await setPairingSession(
          code,
          {
            status: 'pending',
            createdAt: Date.now(),
          },
          PENDING_TTL_SECONDS
        );

        res.status(200).json({
          code,
          formattedCode: formatCode(code),
          expiresInSeconds: PENDING_TTL_SECONDS,
          storageMode: getStorageMode(),
        });
        return;
      }

      if (action === 'create_claim') {
        const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
        if (!accessToken) {
          res.status(400).json({ error: 'Token Google mancante. Accedi prima con Google.' });
          return;
        }

        const selectedCalendarIds = Array.isArray(body.selectedCalendarIds)
          ? body.selectedCalendarIds.filter((x): x is string => typeof x === 'string')
          : [];

        const code = generateCode();
        await setPairingSession(
          code,
          {
            status: 'completed',
            createdAt: Date.now(),
            accessToken,
            expiresIn: typeof body.expiresIn === 'number' ? body.expiresIn : 3600,
            refreshToken:
              typeof body.refreshToken === 'string' && body.refreshToken.trim()
                ? body.refreshToken.trim()
                : undefined,
            selectedCalendarIds,
            userEmail: typeof body.userEmail === 'string' ? body.userEmail : undefined,
          },
          PENDING_TTL_SECONDS
        );

        res.status(200).json({
          code,
          formattedCode: formatCode(code),
          expiresInSeconds: PENDING_TTL_SECONDS,
          storageMode: getStorageMode(),
        });
        return;
      }

      if (action === 'complete') {
        const code = normalizeCode(body.code);
        const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';

        if (code.length !== CODE_LENGTH) {
          res.status(400).json({ error: 'Inserisci un codice valido di 6 caratteri' });
          return;
        }
        if (!accessToken) {
          res.status(400).json({ error: 'Token Google mancante. Accedi prima con Google.' });
          return;
        }

        const existing = await getPairingSession(code);
        if (!existing) {
          res.status(404).json({
            error: 'Codice non trovato o scaduto. Genera un nuovo codice sugli occhiali.',
          });
          return;
        }

        const selectedCalendarIds = Array.isArray(body.selectedCalendarIds)
          ? body.selectedCalendarIds.filter((x): x is string => typeof x === 'string')
          : [];

        await setPairingSession(
          code,
          {
            status: 'completed',
            createdAt: existing.createdAt,
            accessToken,
            expiresIn: typeof body.expiresIn === 'number' ? body.expiresIn : 3600,
            refreshToken:
              typeof body.refreshToken === 'string' && body.refreshToken.trim()
                ? body.refreshToken.trim()
                : undefined,
            selectedCalendarIds,
            userEmail: typeof body.userEmail === 'string' ? body.userEmail : undefined,
          },
          COMPLETED_TTL_SECONDS
        );

        res.status(200).json({ ok: true });
        return;
      }

      res.status(400).json({ error: 'Azione non supportata' });
      return;
    }

    res.status(405).json({ error: 'Metodo non consentito' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Errore interno del server';
    res.status(500).json({ error: msg });
  }
}
