import { timingSafeEqual } from 'node:crypto';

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

interface ProxyRequestBody {
  action?: 'status' | 'models' | 'generateContent' | 'predict';
  model?: string;
  payload?: unknown;
}

// Google은 모델을 자주 새로 내고 옛 모델을 닫는다(예: 2026-12-01 gemini-2.5-flash 종료).
// 그래서 고정 목록 대신 Gemini 계열 이름(gemini-…, imagen-…)은 허용하고,
// 요금이 아주 비싼 'ultra' 계열과 이상한 이름만 막는다.
const MODEL_NAME_RE = /^(gemini|imagen)-[a-z0-9][a-z0-9.-]{1,60}$/;
const BLOCKED_MODEL_RE = /ultra/i;

function isAllowedModel(model: string): boolean {
  return MODEL_NAME_RE.test(model) && !BLOCKED_MODEL_RE.test(model);
}

const MAX_OUTPUT_TOKENS_CAP = 32768;
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 55_000;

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

// PIN 실패 제한 (같은 서버 인스턴스 메모리 기준)
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const FAIL_LIMIT = 10;
const FAIL_DELAY_MS = 1500;
const pinFailures = new Map<string, { count: number; firstAt: number }>();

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

// --- 틀린 횟수를 서버 저장소(Upstash Redis)에 함께 센다 (api/sync.ts 와 같은 키) ---
// 저장소가 연결돼 있으면 서버 인스턴스가 여러 개여도, AI 주소·저장 주소 어느 쪽으로 맞혀 보든 같이 센다.
// 연결돼 있지 않으면 예전처럼 이 서버 메모리로만 센다.
const GLOBAL_FAIL_LIMIT = 60;
const FAIL_WINDOW_SEC = FAIL_WINDOW_MS / 1000;

function findRedisConfig(): { url: string; token: string } | null {
  const env = process.env;
  const pairs: [string, string][] = [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
  ];
  for (const name of Object.keys(env)) {
    if (name.endsWith('_KV_REST_API_URL')) pairs.push([name, name.replace(/_URL$/, '_TOKEN')]);
  }
  for (const [urlName, tokenName] of pairs) {
    const url = (env[urlName] ?? '').trim().replace(/\/+$/, '');
    const token = (env[tokenName] ?? '').trim();
    if (url.startsWith('https://') && token) return { url, token };
  }
  return null;
}

async function redisPipeline(commands: (string | number)[][]): Promise<unknown[] | null> {
  const cfg = findRedisConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands.map((cmd) => cmd.map(String))),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { result?: unknown; error?: string }[];
    if (!Array.isArray(data) || data.some((d) => d && d.error)) return null;
    return data.map((d) => d?.result ?? null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function memoryLockedOut(ip: string, now: number): boolean {
  const entry = pinFailures.get(ip);
  if (!entry) return false;
  if (now - entry.firstAt > FAIL_WINDOW_MS) {
    pinFailures.delete(ip);
    return false;
  }
  return entry.count >= FAIL_LIMIT;
}

/** 막혔는지, 그리고 저장소에 이 주소의 틀린 기록이 있는지 */
async function checkLockout(ip: string, now: number): Promise<{ locked: boolean; storedFailures: boolean }> {
  if (memoryLockedOut(ip, now)) return { locked: true, storedFailures: true };
  const result = await redisPipeline([['MGET', `bs1:fail:${ip}`, 'bs1:failall']]);
  const values = result && Array.isArray(result[0]) ? (result[0] as unknown[]) : [];
  const ipCount = Number(values[0] ?? 0) || 0;
  const allCount = Number(values[1] ?? 0) || 0;
  return { locked: ipCount >= FAIL_LIMIT || allCount >= GLOBAL_FAIL_LIMIT, storedFailures: ipCount > 0 };
}

async function recordFailure(ip: string, now: number): Promise<void> {
  const entry = pinFailures.get(ip);
  if (!entry || now - entry.firstAt > FAIL_WINDOW_MS) {
    pinFailures.set(ip, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
  // 메모리가 끝없이 늘지 않도록 오래된 기록 정리
  if (pinFailures.size > 5000) {
    for (const [key, val] of pinFailures) {
      if (now - val.firstAt > FAIL_WINDOW_MS) pinFailures.delete(key);
    }
  }
  await redisPipeline([
    ['SET', `bs1:fail:${ip}`, 0, 'EX', FAIL_WINDOW_SEC, 'NX'],
    ['INCR', `bs1:fail:${ip}`],
    ['SET', 'bs1:failall', 0, 'EX', FAIL_WINDOW_SEC, 'NX'],
    ['INCR', 'bs1:failall'],
  ]);
}

async function clearFailures(ip: string, storedFailures: boolean): Promise<void> {
  pinFailures.delete(ip);
  if (storedFailures) await redisPipeline([['DEL', `bs1:fail:${ip}`]]);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseBody(raw: unknown): ProxyRequestBody {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as ProxyRequestBody;
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') {
    return raw as ProxyRequestBody;
  }
  return {};
}

function clampGenerationConfig(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return payload ?? {};
  const p = payload as Record<string, unknown>;
  const gc = p.generationConfig;
  if (gc && typeof gc === 'object') {
    const config = gc as Record<string, unknown>;
    const max = config.maxOutputTokens;
    if (typeof max === 'number' && (!Number.isFinite(max) || max > MAX_OUTPUT_TOKENS_CAP)) {
      return { ...p, generationConfig: { ...config, maxOutputTokens: MAX_OUTPUT_TOKENS_CAP } };
    }
  }
  return p;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: IncomingReq, res: OutgoingRes): Promise<void> {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: { message: 'POST 요청만 받아요.' } });
    return;
  }

  const geminiApiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const familyPin = (process.env.FAMILY_PIN ?? '').trim();

  if (!geminiApiKey || !familyPin) {
    res.status(500).json({
      error: {
        code: 'NOT_CONFIGURED',
        message: '가족 서버 준비가 덜 됐어요. 관리자에게 알려 주세요.',
      },
    });
    return;
  }

  const ip = getClientIp(req);
  const now = Date.now();
  const lockout = await checkLockout(ip, now);
  if (lockout.locked) {
    res.status(429).json({
      error: {
        code: 'TOO_MANY_PIN_FAILURES',
        message: '비밀번호를 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요.',
      },
    });
    return;
  }

  const providedPin = getHeader(req, 'x-family-pin');
  if (!providedPin || !pinMatches(providedPin, familyPin)) {
    await recordFailure(ip, now);
    await sleep(FAIL_DELAY_MS);
    res.status(401).json({
      error: {
        code: 'BAD_PIN',
        message: '가족 비밀번호(PIN)가 맞지 않아요.',
      },
    });
    return;
  }
  await clearFailures(ip, lockout.storedFailures);

  const contentLength = Number(getHeader(req, 'content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    res.status(413).json({ error: { message: '보낸 내용이 너무 커요.' } });
    return;
  }

  const body = parseBody(req.body);
  const action = body.action ?? 'models';

  try {
    if (action === 'status' || action === 'models') {
      const upstream = await fetchWithTimeout(
        'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
        { headers: { 'x-goog-api-key': geminiApiKey } }
      );
      const data = (await upstream.json().catch(() => ({}))) as unknown;
      res.status(upstream.status).json(data);
      return;
    }

    if (action !== 'generateContent' && action !== 'predict') {
      res.status(400).json({
        error: { message: '지원하지 않는 요청이에요.' },
      });
      return;
    }

    const model = typeof body.model === 'string' ? body.model.trim() : '';
    if (!model || !isAllowedModel(model)) {
      res.status(400).json({
        error: { code: 'MODEL_NOT_ALLOWED', message: '가족 서버에서 쓸 수 없는 모델이에요.' },
      });
      return;
    }

    const payloadText = JSON.stringify(clampGenerationConfig(body.payload));
    if (payloadText.length > MAX_BODY_BYTES) {
      res.status(413).json({ error: { message: '보낸 내용이 너무 커요.' } });
      return;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:${action}`;

    const upstream = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiApiKey },
      body: payloadText,
    });

    const data = (await upstream.json().catch(() => ({}))) as unknown;
    res.status(upstream.status).json(data);
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    res.status(aborted ? 504 : 502).json({
      error: {
        message: aborted
          ? 'AI 응답이 너무 오래 걸려요. 잠시 뒤 다시 해 주세요.'
          : '가족 서버가 AI와 연결하지 못했어요. 잠시 뒤 다시 해 주세요.',
      },
    });
  }
}
