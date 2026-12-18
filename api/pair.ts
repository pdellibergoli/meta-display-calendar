import { randomBytes } from 'node:crypto';

/**
 * Self-contained Vercel Serverless Function for 5-minute pairing / QR claim sessions.
 * Uses Upstash Redis / Vercel KV REST API automatically when configured
 * (KV_REST_API_URL + KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN),
 * with an in-memory fallback for local dev.
 */

interface PairingSession {
  status: 'pending' | 'completed';
  createdAt: number;
  accessToken?: string;
  expiresIn?: number;
  refreshToken?: string;
  selectedCalendarIds?: string[];
  userEmail?: string;
}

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

// Excludes visually ambiguous characters (0, O, 1, I, L) for effortless reading on glasses
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const PENDING_TTL_SECONDS = 300; // 5 minutes
const COMPLETED_TTL_SECONDS = 120; // 2 minutes for glasses polling pickup
const KEY_PREFIX = 'mrbd_cal_pair:';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const globalStore = globalThis as unknown as {
  __mrbdPairMemoryStore?: Map<string, MemoryEntry>;
};
const memoryStore: Map<string, MemoryEntry> =
  globalStore.__mrbdPairMemoryStore ?? new Map<string, MemoryEntry>();
globalStore.__mrbdPairMemoryStore = memoryStore;

function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

function getStorageMode(): 'redis' | 'memory' {
  return getRedisConfig() ? 'redis' : 'memory';
}

async function redisCommand(command: Array<string | number>): Promise<unknown> {
  const cfg = getRedisConfig();
  if (!cfg) return null;

  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });

  if (!res.ok) {
    throw new Error(`Redis REST error (${res.status})`);
  }
  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
  return data.result;
}

async function setPairingSession(
  code: string,
  session: PairingSession,
  ttlSeconds: number
): Promise<void> {
  const key = `${KEY_PREFIX}${code}`;
  const serialized = JSON.stringify(session);

  if (getRedisConfig()) {
    await redisCommand(['SET', key, serialized, 'EX', ttlSeconds]);
    return;
  }

  memoryStore.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

async function getPairingSession(code: string): Promise<PairingSession | null> {
  const key = `${KEY_PREFIX}${code}`;

  if (getRedisConfig()) {
    const raw = await redisCommand(['GET', key]);
    if (typeof raw !== 'string' || !raw) return null;
    try {
      return JSON.parse(raw) as PairingSession;
    } catch {
      return null;
    }
  }

  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  try {
    return JSON.parse(entry.value) as PairingSession;
  } catch {
    return null;
  }
}

async function deletePairingSession(code: string): Promise<void> {
  const key = `${KEY_PREFIX}${code}`;

  if (getRedisConfig()) {
    await redisCommand(['DEL', key]);
    return;
  }

  memoryStore.delete(key);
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
