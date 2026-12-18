/**
 * Lightweight key-value pairing store for Vercel Serverless Functions.
 * - Uses Upstash Redis / Vercel KV REST API automatically when configured
 *   (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN or KV_REST_API_URL + KV_REST_API_TOKEN).
 * - Falls back to an in-memory Map for local development or single-instance testing.
 */

export interface PairingSession {
  status: 'pending' | 'completed';
  createdAt: number;
  accessToken?: string;
  expiresIn?: number;
  refreshToken?: string;
  selectedCalendarIds?: string[];
  userEmail?: string;
}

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

export function getStorageMode(): 'redis' | 'memory' {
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

export async function setPairingSession(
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

export async function getPairingSession(code: string): Promise<PairingSession | null> {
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

export async function deletePairingSession(code: string): Promise<void> {
  const key = `${KEY_PREFIX}${code}`;

  if (getRedisConfig()) {
    await redisCommand(['DEL', key]);
    return;
  }

  memoryStore.delete(key);
}
