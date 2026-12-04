import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * 가족 서버 저장 (PC·휴대폰에서 같은 원고 보기)
 *
 * - 저장소: Upstash Redis (Vercel Marketplace 에서 연결하면 KV_REST_API_URL·KV_REST_API_TOKEN 이 생긴다)
 * - 모든 요청은 가족 PIN(X-Family-Pin)을 서버가 매번 확인한다.
 * - 항목(책·캐릭터·세계관·수업 기록·쓰기 기록)마다 판 번호(rev)를 두고,
 *   기기가 알던 판 번호(baseRev)가 지금 서버 판과 같을 때만 덮어쓴다 → 다른 기기 글을 모르고 덮어쓰지 않는다.
 * - 덮어쓰거나 지울 때는 직전 내용을 항목별 보관함(최근 8개)에 남긴다.
 * - 그림(data:image)은 책과 따로, 내용의 sha256 이름으로 한 번만 저장한다.
 *
 * 이 파일은 다른 로컬 파일을 import 하지 않는다 (Vercel ESM 경로 문제를 피하려고 gemini.ts 와 같은 도우미를 따로 둠).
 */

interface IncomingReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface OutgoingRes {
  status: (code: number) => OutgoingRes;
  setHeader: (name: string, value: string) => void;
  json: (data: unknown) => void;
  end: (body?: string) => void;
}

type SyncAction =
  | 'status'
  | 'manifest'
  | 'get'
  | 'put'
  | 'stash'
  | 'imgHas'
  | 'imgPut'
  | 'imgGet';

interface SyncBody {
  action?: SyncAction;
  key?: unknown;
  keys?: unknown;
  baseRev?: unknown;
  hash?: unknown;
  hashes?: unknown;
  updatedAt?: unknown;
  deleted?: unknown;
  data?: unknown;
}

// ---------- 공통: 주소 허용(CORS)·PIN ----------

// 이 앱의 기본 배포 주소(src/services/aiService.ts DEFAULT_FAMILY_PROXY_ORIGIN 과 같게 유지)
const APP_ORIGIN = 'https://byeolsup-atelier.vercel.app';
const APP_PREVIEW_ORIGIN_RE = /^https:\/\/byeolsup-atelier(-[a-z0-9-]+)?\.vercel\.app$/i;
const LOCAL_ORIGIN_RES: RegExp[] = [
  /^https:\/\/localhost$/i,
  /^capacitor:\/\/localhost$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
  /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/,
  /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/,
];

const FAIL_WINDOW_SEC = 15 * 60;
const FAIL_LIMIT = 10;
const FAIL_DELAY_MS = 1500;
const memoryFailures = new Map<string, { count: number; firstAt: number }>();

function getHeader(req: IncomingReq, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(req.headers)) {
    if (k.toLowerCase() === lower) {
      if (Array.isArray(v)) return (v[0] ?? '').trim();
      return typeof v === 'string' ? v.trim() : '';
    }
  }
  return '';
}

function isAllowedOrigin(origin: string, req: IncomingReq): boolean {
  if (!origin) return false;
  if (origin === APP_ORIGIN || APP_PREVIEW_ORIGIN_RE.test(origin)) return true;
  const host = getHeader(req, 'host');
  if (host && origin.toLowerCase() === `https://${host.toLowerCase()}`) return true;
  return LOCAL_ORIGIN_RES.some((re) => re.test(origin));
}

function setCorsHeaders(req: IncomingReq, res: OutgoingRes): void {
  const origin = getHeader(req, 'origin');
  if (!isAllowedOrigin(origin, req)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Family-Pin');
  res.setHeader('Access-Control-Max-Age', '600');
}

function getClientIp(req: IncomingReq): string {
  const forwarded = getHeader(req, 'x-forwarded-for');
  const first = forwarded.split(',')[0]?.trim();
  return (first || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function pinMatches(provided: string, expected: string): boolean {
  const a = new TextEncoder().encode(provided);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------- Redis (Upstash REST) ----------

interface RedisConfig {
  url: string;
  token: string;
}

/** Vercel 연결 방식에 따라 이름이 조금 다를 수 있어 여러 이름을 찾아본다 */
function findRedisConfig(): RedisConfig | null {
  const env = process.env;
  const pairs: [string, string][] = [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
  ];
  // 저장소를 연결할 때 앞말(예: STORAGE_)을 붙였으면 그 이름도 찾는다
  for (const name of Object.keys(env)) {
    if (name.endsWith('_KV_REST_API_URL')) {
      pairs.push([name, name.replace(/_URL$/, '_TOKEN')]);
    }
  }
  for (const [urlName, tokenName] of pairs) {
    const url = (env[urlName] ?? '').trim().replace(/\/+$/, '');
    const token = (env[tokenName] ?? '').trim();
    if (url.startsWith('https://') && token) return { url, token };
  }
  return null;
}

type RedisArg = string | number;

class RedisError extends Error {}

async function redisPipeline(cfg: RedisConfig, commands: RedisArg[][]): Promise<unknown[]> {
  if (commands.length === 0) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands.map((cmd) => cmd.map(String))),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new RedisError(`저장소 응답 오류 ${response.status}`);
    }
    const data = (await response.json()) as { result?: unknown; error?: string }[];
    if (!Array.isArray(data)) throw new RedisError('저장소 응답 형식 오류');
    return data.map((item) => {
      if (item && typeof item === 'object' && 'error' in item && item.error) {
        throw new RedisError('저장소 명령 오류');
      }
      return item?.result ?? null;
    });
  } finally {
    clearTimeout(timer);
  }
}

async function redis(cfg: RedisConfig, ...command: RedisArg[]): Promise<unknown> {
  const [result] = await redisPipeline(cfg, [command]);
  return result;
}

// 저장 키 이름 (bs1 = 별숲 저장 형식 1)
const K = {
  rev: 'bs1:rev',
  meta: 'bs1:meta',
  data: (key: string) => `bs1:d:${key}`,
  hist: (key: string) => `bs1:h:${key}`,
  lock: (key: string) => `bs1:lock:${key}`,
  img: (hash: string) => `bs1:img:${hash}`,
  fail: (ip: string) => `bs1:fail:${ip}`,
  failAll: 'bs1:failall',
};

const ITEM_KEY_RE = /^(book|char|world|lesson|extra):[A-Za-z0-9._~%-]{1,160}$/;
const HASH_RE = /^[a-f0-9]{64}$/;
const IMAGE_DATA_RE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+=*$/;
const MAX_ITEM_BYTES = 3_000_000; // 그림을 뺀 글 (책 한 권 + 판본 20개도 넉넉). Vercel 요청 한도 4.5MB 안
const MAX_IMAGE_CHARS = 3_600_000; // Vercel 요청 한도(4.5MB) 안
const MAX_GET_RESPONSE_BYTES = 3_500_000; // Vercel 응답 한도 4.5MB 안 (한글은 글자당 3바이트)
const HISTORY_KEEP = 8;

function asItemKey(value: unknown): string | null {
  return typeof value === 'string' && ITEM_KEY_RE.test(value) ? value : null;
}

function asHash(value: unknown): string | null {
  return typeof value === 'string' && HASH_RE.test(value) ? value : null;
}

function asIsoTime(value: unknown): string {
  if (typeof value !== 'string' || value.length > 40) return '';
  return Number.isFinite(Date.parse(value)) ? value : '';
}

/** 저장할 내용은 JSON 객체 글이어야 한다 */
function asItemData(value: unknown): string | null {
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') > MAX_ITEM_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return null;
  } catch {
    return null;
  }
  return value;
}

function parseBody(raw: unknown): SyncBody {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as SyncBody) : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') return raw as SyncBody;
  return {};
}

// ---------- PIN 실패 제한 (저장소에 기록 → 서버 인스턴스가 여러 개여도 같이 센다) ----------
// api/gemini.ts 도 같은 키(bs1:fail:*)를 쓴다 → 어느 주소로 맞혀 보든 같이 센다.
// - 한 주소(IP)에서 15분에 10번 틀리면 그 주소를 막는다.
// - 주소를 바꿔 가며 맞혀 보는 것을 막으려고, 모든 주소를 합쳐 15분에 60번 틀리면 잠시 모두 막는다.

const GLOBAL_FAIL_LIMIT = 60;
/** 막힌 주소는 잠깐 서버 메모리에도 기억해 저장소 명령을 아낀다 */
const lockedUntil = new Map<string, number>();

interface FailState {
  locked: boolean;
  /** 이 주소가 틀린 횟수 (맞히면 지운다) */
  ipCount: number;
}

async function readFailState(cfg: RedisConfig, ip: string): Promise<FailState> {
  const now = Date.now();
  const until = lockedUntil.get(ip) ?? lockedUntil.get('*') ?? 0;
  if (until > now) return { locked: true, ipCount: FAIL_LIMIT };
  try {
    const result = await redis(cfg, 'MGET', K.fail(ip), K.failAll);
    const [ipRaw, allRaw] = Array.isArray(result) ? result : [];
    const ipCount = Number(ipRaw ?? 0) || 0;
    const allCount = Number(allRaw ?? 0) || 0;
    if (ipCount >= FAIL_LIMIT) lockedUntil.set(ip, now + 60_000);
    if (allCount >= GLOBAL_FAIL_LIMIT) lockedUntil.set('*', now + 60_000);
    if (lockedUntil.size > 5000) lockedUntil.clear();
    return { locked: ipCount >= FAIL_LIMIT || allCount >= GLOBAL_FAIL_LIMIT, ipCount };
  } catch {
    const entry = memoryFailures.get(ip);
    const count = entry && now - entry.firstAt < FAIL_WINDOW_SEC * 1000 ? entry.count : 0;
    return { locked: count >= FAIL_LIMIT, ipCount: count };
  }
}

async function recordFailure(cfg: RedisConfig, ip: string): Promise<void> {
  try {
    await redisPipeline(cfg, [
      // 처음 틀릴 때만 15분 시계를 건다 (INCR 은 남은 시간을 그대로 둔다)
      ['SET', K.fail(ip), 0, 'EX', FAIL_WINDOW_SEC, 'NX'],
      ['INCR', K.fail(ip)],
      ['SET', K.failAll, 0, 'EX', FAIL_WINDOW_SEC, 'NX'],
      ['INCR', K.failAll],
    ]);
  } catch {
    const now = Date.now();
    const entry = memoryFailures.get(ip);
    if (!entry || now - entry.firstAt > FAIL_WINDOW_SEC * 1000) {
      memoryFailures.set(ip, { count: 1, firstAt: now });
    } else {
      entry.count += 1;
    }
    if (memoryFailures.size > 5000) memoryFailures.clear();
  }
}

// ---------- 항목 잠금 (같은 항목을 두 기기가 동시에 쓸 때 차례대로) ----------

async function withItemLock<T>(cfg: RedisConfig, key: string, work: () => Promise<T>): Promise<T | 'busy'> {
  const lockKey = K.lock(key);
  const token = createHash('sha256').update(`${Date.now()}-${Math.random()}`).digest('hex').slice(0, 16);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const ok = await redis(cfg, 'SET', lockKey, token, 'NX', 'PX', 10_000);
    if (ok === 'OK') {
      try {
        return await work();
      } finally {
        try {
          const holder = await redis(cfg, 'GET', lockKey);
          if (holder === token) await redis(cfg, 'DEL', lockKey);
        } catch {
          // 잠금은 10초 뒤 저절로 풀린다
        }
      }
    }
    await sleep(150 + attempt * 100);
  }
  return 'busy';
}

// ---------- 요청 처리 ----------

function fail(res: OutgoingRes, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

export default async function handler(req: IncomingReq, res: OutgoingRes): Promise<void> {
  setCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    fail(res, 405, 'METHOD', 'POST 요청만 받아요.');
    return;
  }

  const familyPin = (process.env.FAMILY_PIN ?? '').trim();
  if (!familyPin) {
    fail(res, 500, 'NOT_CONFIGURED', '가족 서버 준비가 덜 됐어요. 관리자에게 알려 주세요.');
    return;
  }
  const cfg = findRedisConfig();
  if (!cfg) {
    fail(res, 503, 'NO_STORAGE', '서버 저장소가 아직 연결되지 않았어요. 관리자에게 알려 주세요.');
    return;
  }

  const ip = getClientIp(req);
  const failState = await readFailState(cfg, ip);
  if (failState.locked) {
    fail(res, 429, 'TOO_MANY_PIN_FAILURES', '비밀번호를 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요.');
    return;
  }
  const providedPin = getHeader(req, 'x-family-pin');
  if (!providedPin || !pinMatches(providedPin, familyPin)) {
    await recordFailure(cfg, ip);
    await sleep(FAIL_DELAY_MS);
    fail(res, 401, 'BAD_PIN', '가족 비밀번호(PIN)가 맞지 않아요.');
    return;
  }
  if (failState.ipCount > 0) {
    // 맞혔으니 이 주소의 틀린 횟수는 지운다 (집 와이파이를 같이 쓰는 가족이 잠기지 않게)
    try {
      await redis(cfg, 'DEL', K.fail(ip));
    } catch {
      // 15분 뒤 저절로 지워진다
    }
  }
  memoryFailures.delete(ip);

  const body = parseBody(req.body);

  try {
    switch (body.action) {
      case 'status': {
        res.status(200).json({ ok: true });
        return;
      }

      case 'manifest': {
        const [revs, metas] = await redisPipeline(cfg, [
          ['HGETALL', K.rev],
          ['HGETALL', K.meta],
        ]);
        const revMap = pairsToMap(revs);
        const metaMap = pairsToMap(metas);
        const items = Object.entries(revMap).map(([k, r]) => {
          let meta: { h?: string; u?: string; d?: boolean } = {};
          try {
            meta = JSON.parse(metaMap[k] ?? '{}') as typeof meta;
          } catch {
            meta = {};
          }
          return { k, r: Number(r) || 0, h: meta.h ?? '', u: meta.u ?? '', d: meta.d === true };
        });
        res.status(200).json({ items });
        return;
      }

      case 'get': {
        const keys = Array.isArray(body.keys) ? body.keys.map(asItemKey) : [];
        if (keys.length === 0 || keys.length > 40 || keys.some((k) => !k)) {
          fail(res, 400, 'BAD_REQUEST', '요청이 올바르지 않아요.');
          return;
        }
        const validKeys = keys as string[];
        const results = await redisPipeline(cfg, [
          ['MGET', ...validKeys.map((k) => K.data(k))],
          ['HMGET', K.rev, ...validKeys],
        ]);
        const datas = Array.isArray(results[0]) ? (results[0] as unknown[]) : [];
        const revs = Array.isArray(results[1]) ? (results[1] as unknown[]) : [];
        const items: { k: string; r: number; data: string | null }[] = [];
        const pending: string[] = [];
        let total = 0;
        validKeys.forEach((k, i) => {
          const data = typeof datas[i] === 'string' ? (datas[i] as string) : null;
          const size = data ? Buffer.byteLength(data, 'utf8') : 0;
          if (items.length > 0 && total + size > MAX_GET_RESPONSE_BYTES) {
            pending.push(k);
            return;
          }
          total += size;
          items.push({ k, r: Number(revs[i]) || 0, data });
        });
        res.status(200).json({ items, pending });
        return;
      }

      case 'put': {
        const key = asItemKey(body.key);
        const baseRev = typeof body.baseRev === 'number' && Number.isInteger(body.baseRev) ? body.baseRev : -1;
        const hash = asHash(body.hash);
        const deleted = body.deleted === true;
        const data = deleted ? null : asItemData(body.data);
        if (!key || baseRev < 0 || !hash || (!deleted && !data)) {
          fail(res, 400, 'BAD_REQUEST', '저장할 내용이 올바르지 않거나 너무 커요.');
          return;
        }
        const updatedAt = asIsoTime(body.updatedAt) || new Date().toISOString();
        const result = await withItemLock(cfg, key, async () => {
          const [curRevRaw, curMeta, curData] = await redisPipeline(cfg, [
            ['HGET', K.rev, key],
            ['HGET', K.meta, key],
            ['GET', K.data(key)],
          ]);
          const curRev = Number(curRevRaw) || 0;
          if (curRev !== baseRev) return { conflict: true as const, rev: curRev };
          const nextRev = curRev + 1;
          const commands: RedisArg[][] = [];
          if (typeof curData === 'string') {
            // 직전 판본 보관
            commands.push([
              'LPUSH',
              K.hist(key),
              JSON.stringify({ rev: curRev, meta: safeParse(curMeta), savedAt: new Date().toISOString(), data: curData }),
            ]);
            commands.push(['LTRIM', K.hist(key), 0, HISTORY_KEEP - 1]);
          }
          commands.push(['HSET', K.rev, key, nextRev]);
          commands.push([
            'HSET',
            K.meta,
            key,
            JSON.stringify({ h: hash, u: updatedAt, d: deleted, t: new Date().toISOString() }),
          ]);
          if (deleted) commands.push(['DEL', K.data(key)]);
          else commands.push(['SET', K.data(key), data as string]);
          await redisPipeline(cfg, commands);
          return { conflict: false as const, rev: nextRev };
        });
        if (result === 'busy') {
          fail(res, 503, 'BUSY', '다른 기기가 저장하는 중이에요. 잠시 뒤 다시 해 주세요.');
          return;
        }
        if (result.conflict) {
          res.status(409).json({ error: { code: 'CONFLICT', message: '다른 기기에서 먼저 고쳤어요.' }, rev: result.rev });
          return;
        }
        res.status(200).json({ rev: result.rev });
        return;
      }

      case 'stash': {
        // 부딪쳐서 이 기기 쪽이 밀린 판본을 서버 보관함에 남긴다
        const key = asItemKey(body.key);
        const data = asItemData(body.data);
        if (!key || !data) {
          fail(res, 400, 'BAD_REQUEST', '보관할 내용이 올바르지 않아요.');
          return;
        }
        await redisPipeline(cfg, [
          [
            'LPUSH',
            K.hist(key),
            JSON.stringify({ rev: -1, conflict: true, savedAt: new Date().toISOString(), data }),
          ],
          ['LTRIM', K.hist(key), 0, HISTORY_KEEP - 1],
        ]);
        res.status(200).json({ ok: true });
        return;
      }

      case 'imgHas': {
        const hashes = Array.isArray(body.hashes) ? body.hashes.map(asHash) : [];
        if (hashes.length > 300 || hashes.some((h) => !h)) {
          fail(res, 400, 'BAD_REQUEST', '요청이 올바르지 않아요.');
          return;
        }
        const list = hashes as string[];
        const results = await redisPipeline(cfg, list.map((h) => ['EXISTS', K.img(h)]));
        res.status(200).json({ present: list.filter((_, i) => Number(results[i]) === 1) });
        return;
      }

      case 'imgPut': {
        const hash = asHash(body.hash);
        const data = typeof body.data === 'string' ? body.data : '';
        if (!hash || !data || data.length > MAX_IMAGE_CHARS || !IMAGE_DATA_RE.test(data)) {
          fail(res, 400, 'BAD_IMAGE', '그림 형식이 올바르지 않거나 너무 커요.');
          return;
        }
        const actual = createHash('sha256').update(data, 'utf8').digest('hex');
        if (actual !== hash) {
          fail(res, 400, 'BAD_IMAGE', '그림 내용이 이름과 맞지 않아요.');
          return;
        }
        await redis(cfg, 'SET', K.img(hash), data, 'NX');
        res.status(200).json({ ok: true });
        return;
      }

      case 'imgGet': {
        const hash = asHash(body.hash);
        if (!hash) {
          fail(res, 400, 'BAD_REQUEST', '요청이 올바르지 않아요.');
          return;
        }
        const data = await redis(cfg, 'GET', K.img(hash));
        if (typeof data !== 'string') {
          fail(res, 404, 'NOT_FOUND', '서버에 그 그림이 없어요.');
          return;
        }
        res.status(200).json({ data });
        return;
      }

      default:
        fail(res, 400, 'BAD_ACTION', '지원하지 않는 요청이에요.');
    }
  } catch (error) {
    // 내용·비밀번호는 기록하지 않는다
    console.warn('[sync] 저장소 오류:', error instanceof Error ? error.name : 'unknown');
    fail(res, 502, 'STORAGE_ERROR', '서버 저장소와 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
  }
}

function pairsToMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (Array.isArray(raw)) {
    for (let i = 0; i + 1 < raw.length; i += 2) {
      out[String(raw[i])] = String(raw[i + 1]);
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) out[k] = String(v);
  }
  return out;
}

function safeParse(raw: unknown): unknown {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
