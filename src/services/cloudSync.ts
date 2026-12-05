/**
 * 서버 저장 — PC와 휴대폰에서 같은 원고를 보게 맞춘다.
 *
 * 원칙
 * - 기기 저장(IndexedDB·localStorage)이 먼저다. 인터넷이 없으면 맞추기만 건너뛰고 기기 저장은 그대로 된다.
 * - 항목(책·내 캐릭터·내 세계관·수업 기록·쓰기 기록)마다 서버 판 번호(rev)와
 *   '마지막으로 맞춘 내용의 지문(hash)'을 이 기기에 기억해 둔다.
 *     · 이 기기만 바뀜 → 서버에 올림 (서버가 판 번호를 다시 확인한다)
 *     · 서버만 바뀜 → 내려받음
 *     · 둘 다 바뀜(부딪침) → 덮어쓰지 않는다. 최근 것을 쓰고, 밀린 쪽은 보관한다
 *       (책은 '판본'에 글을 남기고, 서버 보관함에도 통째로 남긴다)
 * - 그림(data:image)은 책과 따로 한 번만 올린다. 큰 그림은 올릴 때 JPEG로 줄인다.
 * - IndexedDB 버전은 건드리지 않는다 (/v1 이전 화면과 같이 쓴다). 맞추기 기록은 localStorage 에 둔다.
 */
import { SAMPLE_BOOKS, SAMPLE_CHARACTERS, SAMPLE_WORLDS } from '../data/sampleData';
import type {
  AuthorSettings,
  BookVersion,
  CharacterCard,
  LessonProgress,
  StoryBook,
  WorldCard,
  WritingExtras,
} from '../types';
import { resolveFamilyProxyUrl } from './aiService';
import { normalizeExtras } from './extraStorage';
import {
  normalizeBook,
  normalizeCharacter,
  normalizeLessonProgress,
  normalizeWorld,
} from './storage';

// ---------- 이 기기에 남기는 맞추기 기록 ----------

const CONFIG_KEY = 'byeolsup-atelier-sync';
const META_KEY = 'byeolsup-atelier-sync-meta';
const IMG_MAP_KEY = 'byeolsup-atelier-sync-imgmap';

export interface SyncConfig {
  enabled: boolean;
  lastSyncAt?: string;
  /** 맞추기에 성공한 가족 비밀번호의 지문 — 이 비밀번호일 때만 자동으로 맞춘다 */
  verifiedPin?: string;
}

/** 비밀번호 지문 (비밀번호 자체는 이미 이 기기 설정에 있으므로 간단한 계산으로 충분) */
export function pinFingerprint(pin: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < pin.length; i += 1) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${pin.length}-${h.toString(16)}`;
}

interface ItemMeta {
  /** 마지막으로 맞춘 서버 판 번호 */
  r: number;
  /** 그때 내용 지문 */
  h: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn('[sync] 기록 저장 실패:', error);
  }
}

export function loadSyncConfig(): SyncConfig {
  const raw = readJson<Partial<SyncConfig>>(CONFIG_KEY, {});
  return {
    enabled: raw.enabled === true,
    lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : undefined,
    verifiedPin: typeof raw.verifiedPin === 'string' ? raw.verifiedPin : undefined,
  };
}

export function saveSyncConfig(config: SyncConfig): void {
  writeJson(CONFIG_KEY, config);
}

function loadMeta(): Record<string, ItemMeta> {
  const raw = readJson<Record<string, unknown>>(META_KEY, {});
  const out: Record<string, ItemMeta> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && typeof v === 'object') {
      const m = v as Partial<ItemMeta>;
      if (typeof m.r === 'number' && typeof m.h === 'string') out[k] = { r: m.r, h: m.h };
    }
  }
  return out;
}

function saveMeta(meta: Record<string, ItemMeta>): void {
  writeJson(META_KEY, meta);
}

/**
 * 백업 불러오기·처음 상태로 되돌리기처럼 기기 내용을 통째로 바꾼 뒤에 부른다.
 * 그러면 이 기기는 '처음 맞추는 기기'처럼 행동해서, 바뀐 내용이 서버의 다른 글을 지우지 않는다.
 */
export function forgetSyncHistory(): void {
  try {
    window.localStorage.removeItem(META_KEY);
  } catch {
    // 무시
  }
}

// ---------- 항목 ----------

export type SyncKind = 'book' | 'char' | 'world' | 'lesson' | 'extra';
const EXTRA_NAMES = ['lessonNotes', 'graduation', 'daily', 'submissions', 'practice'] as const;
type ExtraName = (typeof EXTRA_NAMES)[number];

export interface SyncSnapshot {
  books: StoryBook[];
  characters: CharacterCard[];
  worlds: WorldCard[];
  lessonProgress: Record<string, LessonProgress>;
  extras: WritingExtras;
}

/** 서버에서 받은 변경을 기기에 쓰라는 요청. expected 와 지금 값이 다르면(그사이 고침) 건너뛴다 */
export interface RemoteOp {
  key: string;
  kind: SyncKind;
  id: string;
  /** null 이면 지우기 */
  value: unknown;
  /** 계획할 때 본 이 기기의 값 (없었으면 undefined) — 같은 객체인지로 비교 */
  expected: unknown;
}

interface LocalItem {
  key: string;
  kind: SyncKind;
  id: string;
  value: unknown;
  updatedAt: string;
  isSample: boolean;
  form?: unknown;
  formText?: string;
  hash?: string;
}

const SAMPLE_IDS = new Set<string>([
  ...SAMPLE_BOOKS.map((b) => `book:${b.id}`),
  ...SAMPLE_CHARACTERS.map((c) => `char:${c.id}`),
  ...SAMPLE_WORLDS.map((w) => `world:${w.id}`),
]);

function encodeId(id: string): string {
  return encodeURIComponent(id).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

const ITEM_KEY_RE = /^(book|char|world|lesson|extra):[A-Za-z0-9._~%-]{1,160}$/;

function makeKey(kind: SyncKind, id: string): string | null {
  const key = `${kind}:${encodeId(id)}`;
  return ITEM_KEY_RE.test(key) ? key : null;
}

function splitKey(key: string): { kind: SyncKind; id: string } | null {
  const idx = key.indexOf(':');
  if (idx < 0) return null;
  const kind = key.slice(0, idx) as SyncKind;
  try {
    return { kind, id: decodeURIComponent(key.slice(idx + 1)) };
  } catch {
    return null;
  }
}

function collectLocal(snapshot: SyncSnapshot): { items: Map<string, LocalItem>; skipped: number } {
  const items = new Map<string, LocalItem>();
  let skipped = 0;
  const add = (kind: SyncKind, id: string, value: unknown, updatedAt: string) => {
    const key = makeKey(kind, id);
    if (!key) {
      skipped += 1;
      return;
    }
    items.set(key, { key, kind, id, value, updatedAt, isSample: SAMPLE_IDS.has(key) });
  };
  for (const b of snapshot.books) add('book', b.id, b, b.updatedAt);
  for (const c of snapshot.characters) add('char', c.id, c, c.createdAt);
  for (const w of snapshot.worlds) add('world', w.id, w, w.createdAt);
  for (const l of Object.values(snapshot.lessonProgress)) add('lesson', l.lessonId, l, l.updatedAt);
  for (const name of EXTRA_NAMES) add('extra', name, snapshot.extras[name], '');
  return { items, skipped };
}

// ---------- 지문·글로 바꾸기 ----------

/** 키 순서와 상관없이 같은 내용이면 같은 글이 되게 (undefined 는 뺀다) */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined && typeof obj[k] !== 'function')
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

const hashMemo = new Map<string, Promise<string>>();

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** 큰 글(그림)은 같은 글을 여러 번 계산하지 않게 기억해 둔다 */
function sha256Cached(text: string): Promise<string> {
  if (text.length < 50_000) return sha256Hex(text);
  let p = hashMemo.get(text);
  if (!p) {
    p = sha256Hex(text);
    hashMemo.set(text, p);
    if (hashMemo.size > 400) hashMemo.clear();
  }
  return p;
}

// ---------- 그림 ----------

const IMAGE_REF_PREFIX = 'bsimg:';
const INLINE_IMAGE_MAX = 2048; // 이보다 작은 그림(작은 SVG 등)은 책 안에 그대로 둔다
const COMPRESS_OVER = 1_000_000; // 이보다 큰 사진 그림은 올릴 때 줄인다
const MAX_IMAGE_CHARS = 3_500_000;
const IMAGE_DATA_RE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/;

function isBigImage(value: unknown): value is string {
  return typeof value === 'string' && value.length > INLINE_IMAGE_MAX && IMAGE_DATA_RE.test(value);
}

function walkStrings(value: unknown, visit: (s: string) => void): void {
  if (typeof value === 'string') {
    visit(value);
  } else if (Array.isArray(value)) {
    for (const v of value) walkStrings(v, visit);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) walkStrings(v, visit);
  }
}

function mapStrings(value: unknown, fn: (s: string) => string): unknown {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = mapStrings(v, fn);
    return out;
  }
  return value;
}

async function compressImage(dataUrl: string): Promise<string> {
  if (!/^data:image\/(png|jpeg|webp)/.test(dataUrl)) return dataUrl;
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const attempt = (maxSide: number, quality: number): string => {
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.fillStyle = '#ffffff'; // 투명한 부분은 흰 종이로
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  };
  let out = attempt(1600, 0.86);
  if (out.length > MAX_IMAGE_CHARS) out = attempt(1200, 0.72);
  return out.length < dataUrl.length ? out : dataUrl;
}

interface ImageEntry {
  /** 서버에 저장되는(또는 될) 그림의 지문 */
  hash: string;
  /** 이 기기에 있는 원래 그림 */
  original: string;
  /** 서버에 올릴 그림 (줄였으면 줄인 것) — 필요할 때 만든다 */
  upload?: string;
}

async function resolveImage(dataUrl: string, imgMap: Record<string, string>): Promise<ImageEntry> {
  const origHash = await sha256Cached(dataUrl);
  if (dataUrl.length <= COMPRESS_OVER || !/^data:image\/(png|jpeg|webp)/.test(dataUrl)) {
    return { hash: origHash, original: dataUrl, upload: dataUrl };
  }
  const mapped = imgMap[origHash];
  if (mapped) return { hash: mapped, original: dataUrl };
  let upload = dataUrl;
  try {
    upload = await compressImage(dataUrl);
  } catch {
    upload = dataUrl;
  }
  const hash = upload === dataUrl ? origHash : await sha256Hex(upload);
  imgMap[origHash] = hash;
  return { hash, original: dataUrl, upload };
}

// ---------- 서버와 이야기하기 ----------

export class SyncError extends Error {
  constructor(
    message: string,
    readonly offline = false,
    /** 가족 비밀번호가 틀림 → 자동 맞추기를 멈춘다 (계속 틀리면 15분 잠기므로) */
    readonly badPin = false,
    /** 여러 번 틀려 잠깐 막힘 → 15분 쉰다 */
    readonly locked = false
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export function resolveSyncUrl(settings: Pick<AuthorSettings, 'familyProxyBaseUrl'>): string {
  return resolveFamilyProxyUrl(settings).replace(/\/api\/gemini$/, '/api/sync');
}

type Api = (body: Record<string, unknown>) => Promise<{ status: number; data: Record<string, unknown> }>;

function makeApi(url: string, pin: string): Api {
  return async (body) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 90_000);
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Family-Pin': pin },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: 'no-store',
      });
    } catch {
      throw new SyncError(
        '인터넷이 연결되지 않아 서버와 맞추지 못했어요. 이 기기에는 그대로 저장돼 있어요.',
        true
      );
    } finally {
      window.clearTimeout(timer);
    }
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok || response.status === 409) return { status: response.status, data };
    const err = (data.error ?? {}) as { code?: string; message?: string };
    if (response.status === 401) {
      throw new SyncError('가족 비밀번호(PIN)가 맞지 않아요. 설정에서 다시 확인해 주세요.', false, true);
    }
    if (response.status === 429) {
      throw new SyncError(err.message || '비밀번호를 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요.', false, false, true);
    }
    if (err.code === 'NO_STORAGE') {
      throw new SyncError('서버 저장소가 아직 연결되지 않았어요. 관리자에게 알려 주세요.');
    }
    if (response.status === 404 && !err.code) {
      throw new SyncError('서버에 저장 기능이 아직 올라가지 않았어요. 관리자에게 알려 주세요.');
    }
    throw new SyncError(err.message || `서버와 맞추지 못했어요(오류 번호 ${response.status}).`);
  };
}

// ---------- 부딪쳤을 때 합치기 ----------

const CONFLICT_LABEL = '다른 기기에서 고친 판 (자동 보관)';

function timeOf(value: string | undefined): number {
  const t = Date.parse(value ?? '');
  return Number.isFinite(t) ? t : 0;
}

function bookTextKey(book: Pick<StoryBook, 'title' | 'pages'> | BookVersion): string {
  return stableStringify({ t: book.title, p: book.pages.map((p) => p.text) });
}

/** book 의 판본 목록에 other 의 판본들과 other 의 지금 글을 더한다 (같은 글은 한 번만, 최근 20개) */
export function keepOtherVersion(book: StoryBook, other: StoryBook): StoryBook {
  const versions: BookVersion[] = [];
  const seen = new Set<string>();
  for (const v of [...(book.versions ?? []), ...(other.versions ?? [])]) {
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    versions.push(v);
  }
  if (bookTextKey(other) !== bookTextKey(book) && !versions.some((v) => bookTextKey(v) === bookTextKey(other))) {
    versions.unshift({
      id: `ver-sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      savedAt: new Date().toISOString(),
      label: CONFLICT_LABEL,
      title: other.title,
      pages: other.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    });
  }
  versions.sort((a, b) => timeOf(b.savedAt) - timeOf(a.savedAt));
  return { ...book, versions: versions.slice(0, 20) };
}

/** 최근에 고친 책을 쓰고, 밀린 책의 글은 판본으로 남긴다 */
function mergeBooks(local: StoryBook, remote: StoryBook): { merged: StoryBook; localLost: boolean } {
  const localWins = timeOf(local.updatedAt) >= timeOf(remote.updatedAt);
  const winner = localWins ? local : remote;
  const loser = localWins ? remote : local;
  return { merged: keepOtherVersion(winner, loser), localLost: !localWins };
}

// ---------- 서버에서 받은 책 알림 (열려 있는 집필실이 옛 원고로 덮어쓰지 않게) ----------

type RemoteBookListener = (book: StoryBook) => void;
const remoteBookListeners = new Set<RemoteBookListener>();

export function subscribeRemoteBooks(listener: RemoteBookListener): () => void {
  remoteBookListeners.add(listener);
  return () => {
    remoteBookListeners.delete(listener);
  };
}

export function emitRemoteBook(book: StoryBook): void {
  for (const listener of remoteBookListeners) {
    try {
      listener(book);
    } catch (error) {
      console.warn('[sync] 받은 책 알림 처리 오류:', error);
    }
  }
}

function unionById<T extends { id: string }>(local: T[], remote: T[], pickRemote: (l: T, r: T) => boolean): T[] {
  const byId = new Map<string, T>();
  for (const r of remote) byId.set(r.id, r);
  for (const l of local) {
    const r = byId.get(l.id);
    byId.set(l.id, r && pickRemote(l, r) ? r : l);
  }
  // 이 기기 순서를 먼저, 서버에만 있던 것을 뒤에
  const order = [...local.map((l) => l.id), ...remote.map((r) => r.id)];
  const out: T[] = [];
  const done = new Set<string>();
  for (const id of order) {
    if (done.has(id)) continue;
    done.add(id);
    const item = byId.get(id);
    if (item) out.push(item);
  }
  return out;
}

function mergeExtra(name: ExtraName, local: unknown, remote: unknown): unknown {
  const l = normalizeExtras({ [name]: local });
  const r = normalizeExtras({ [name]: remote });
  switch (name) {
    case 'daily':
      return unionById(l.daily, r.daily, () => false).sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt));
    case 'submissions':
      return unionById(l.submissions, r.submissions, (a, b) => timeOf(b.updatedAt) > timeOf(a.updatedAt));
    case 'practice':
      // 같은 연습 글이면 더 최근에 고친 쪽을 남긴다
      return unionById(l.practice, r.practice, (a, b) => timeOf(b.updatedAt) > timeOf(a.updatedAt)).sort(
        (a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt)
      );
    case 'lessonNotes':
      return { ...r.lessonNotes, ...l.lessonNotes };
    case 'graduation': {
      const entries = { ...r.graduation.entries };
      for (const [id, e] of Object.entries(l.graduation.entries)) {
        const other = entries[id];
        if (!other || timeOf(e.addedAt) >= timeOf(other.addedAt)) entries[id] = e;
      }
      return {
        ...l.graduation,
        entries,
        transferredBookId: l.graduation.transferredBookId ?? r.graduation.transferredBookId,
      };
    }
  }
}

function isEmptyExtra(value: unknown): boolean {
  if (Array.isArray(value)) return value.length === 0;
  if (!value || typeof value !== 'object') return true;
  const v = value as Record<string, unknown>;
  if ('entries' in v) {
    return !v.entries || Object.keys(v.entries as object).length === 0;
  }
  return Object.keys(v).length === 0;
}

function normalizeRemote(kind: SyncKind, id: string, raw: unknown): unknown {
  switch (kind) {
    case 'book':
      return normalizeBook(raw);
    case 'char':
      return normalizeCharacter(raw);
    case 'world':
      return normalizeWorld(raw);
    case 'lesson':
      return normalizeLessonProgress(raw);
    case 'extra':
      if ((EXTRA_NAMES as readonly string[]).includes(id)) {
        return normalizeExtras({ [id]: raw })[id as ExtraName];
      }
      return null;
  }
}

// ---------- 맞추기 ----------

export interface SyncResult {
  pushed: number;
  pulled: number;
  removedHere: number;
  conflicts: number;
  /** 이번에 못 하고 다음으로 미룬 것 */
  postponed: number;
  /** 큰 지우기를 막았을 때 */
  heldDeletes: number;
  imagesUploaded: number;
}

export interface SyncDeps {
  settings: Pick<AuthorSettings, 'familyPin' | 'familyProxyBaseUrl'>;
  getSnapshot: () => SyncSnapshot;
  applyRemote: (ops: RemoteOp[]) => Promise<Set<string>>;
  /** 직접 누른 맞추기에서만 준다. 없으면(자동) 큰 지우기는 하지 않고 미룬다 */
  confirmDeletes?: (bookTitles: string[]) => boolean;
  onProgress?: (message: string) => void;
}

const BIG_DELETE_BOOKS = 3;

interface ServerItem {
  k: string;
  r: number;
  h: string;
  u: string;
  d: boolean;
}

let running: Promise<SyncResult> | null = null;

export function runCloudSync(deps: SyncDeps): Promise<SyncResult> {
  if (running) return running;
  running = doSync(deps).finally(() => {
    running = null;
  });
  return running;
}

async function doSync(deps: SyncDeps): Promise<SyncResult> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new SyncError('이 화면 주소에서는 서버 저장을 쓸 수 없어요. 앱이나 https 주소에서 해 주세요.');
  }
  const pin = deps.settings.familyPin.trim();
  if (!pin) throw new SyncError('가족 비밀번호(PIN)를 먼저 넣어 주세요. (설정 → AI 연결)');
  const api = makeApi(resolveSyncUrl(deps.settings), pin);
  const progress = deps.onProgress ?? (() => undefined);
  const result: SyncResult = {
    pushed: 0,
    pulled: 0,
    removedHere: 0,
    conflicts: 0,
    postponed: 0,
    heldDeletes: 0,
    imagesUploaded: 0,
  };

  const meta = loadMeta();
  const imgMap = readJson<Record<string, string>>(IMG_MAP_KEY, {});
  const snapshot = deps.getSnapshot();
  const { items: local, skipped } = collectLocal(snapshot);
  result.postponed += skipped;

  // 1) 그림 지문 계산 (큰 그림은 줄임)
  progress('그림을 살펴보는 중…');
  const images = new Map<string, ImageEntry>(); // 원래 그림 글 → 정보
  const bigImages: string[] = [];
  for (const item of local.values()) {
    walkStrings(item.value, (s) => {
      if (isBigImage(s) && !images.has(s)) {
        images.set(s, { hash: '', original: s });
        bigImages.push(s);
      }
    });
  }
  for (const s of bigImages) {
    images.set(s, await resolveImage(s, imgMap));
  }
  const localByImageHash = new Map<string, string>();
  for (const e of images.values()) localByImageHash.set(e.hash, e.original);

  // 2) 서버에 없는 그림 올리기
  const failedImages = new Set<string>();
  const allHashes = [...new Set([...images.values()].map((e) => e.hash))];
  const present = new Set<string>();
  for (let i = 0; i < allHashes.length; i += 300) {
    const { data } = await api({ action: 'imgHas', hashes: allHashes.slice(i, i + 300) });
    for (const h of Array.isArray(data.present) ? data.present : []) {
      if (typeof h === 'string') present.add(h);
    }
  }
  const missing = [...images.values()].filter((e) => !present.has(e.hash));
  let uploadedCount = 0;
  for (const entry of missing) {
    if (present.has(entry.hash)) continue; // 같은 그림이 두 번 나온 경우
    uploadedCount += 1;
    progress(`그림 올리는 중… (${uploadedCount}/${missing.length})`);
    try {
      let upload = entry.upload;
      if (!upload) {
        // 예전에 줄였던 그림인데 서버에 없다 → 다시 줄인다
        upload = await compressImage(entry.original).catch(() => entry.original);
        const newHash = await sha256Hex(upload);
        if (newHash !== entry.hash) {
          const origHash = await sha256Cached(entry.original);
          imgMap[origHash] = newHash;
          entry.hash = newHash;
          localByImageHash.set(newHash, entry.original);
        }
      }
      if (upload.length > MAX_IMAGE_CHARS) throw new Error('too big');
      await api({ action: 'imgPut', hash: entry.hash, data: upload });
      present.add(entry.hash);
      result.imagesUploaded += 1;
    } catch (error) {
      if (error instanceof SyncError && error.offline) throw error;
      failedImages.add(entry.original);
    }
  }
  writeJson(IMG_MAP_KEY, imgMap);

  // 3) 서버에 보낼 모양(그림 → 이름표)과 지문
  progress('바뀐 곳을 찾는 중…');
  const imageBlocked = new Set<string>(); // 그림을 못 올려서 이번엔 올리지 않을 항목
  for (const item of local.values()) {
    let blocked = false;
    item.form = mapStrings(item.value, (s) => {
      if (!isBigImage(s)) return s;
      if (failedImages.has(s)) blocked = true;
      const entry = images.get(s);
      return entry ? `${IMAGE_REF_PREFIX}${entry.hash}` : s;
    });
    item.formText = stableStringify(item.form);
    item.hash = await sha256Hex(item.formText);
    if (blocked) imageBlocked.add(item.key);
  }

  // 4) 서버 목록
  const manifest = await api({ action: 'manifest' });
  const server = new Map<string, ServerItem>();
  for (const raw of Array.isArray(manifest.data.items) ? manifest.data.items : []) {
    const s = raw as Partial<ServerItem>;
    if (typeof s.k === 'string' && typeof s.r === 'number') {
      server.set(s.k, { k: s.k, r: s.r, h: String(s.h ?? ''), u: String(s.u ?? ''), d: s.d === true });
    }
  }

  // 5) 할 일 정하기
  const pushes: { item: LocalItem; baseRev: number }[] = [];
  const tombstones: { key: string; baseRev: number; title: string }[] = [];
  const pulls: string[] = [];
  const conflicts: string[] = [];
  const localDeletes: { key: string; item: LocalItem; rev: number; h: string }[] = [];

  const allKeys = new Set<string>([...local.keys(), ...server.keys(), ...Object.keys(meta)]);
  for (const key of allKeys) {
    const L = local.get(key);
    const S = server.get(key);
    const M = meta[key];

    if (L && S && !S.d && L.hash === S.h) {
      meta[key] = { r: S.r, h: L.hash! };
      continue;
    }
    const localChanged = L ? !M || L.hash !== M.h : Boolean(M);
    const serverChanged = S ? !M || S.r !== M.r : false;

    if (!S) {
      if (L) pushes.push({ item: L, baseRev: 0 });
      else delete meta[key];
      continue;
    }
    if (S.d) {
      if (L) {
        if ((M && !localChanged) || (!M && L.isSample)) {
          localDeletes.push({ key, item: L, rev: S.r, h: S.h });
        } else {
          pushes.push({ item: L, baseRev: S.r }); // 여기서 고친 글이 있어 되살린다
        }
      } else {
        meta[key] = { r: S.r, h: S.h };
      }
      continue;
    }
    if (!L) {
      if (M && !serverChanged) {
        const book = key.startsWith('book:') ? splitKey(key)?.id : undefined;
        tombstones.push({ key, baseRev: S.r, title: book ?? '' });
      } else {
        pulls.push(key);
      }
      continue;
    }
    // 처음 맞추는 기기의 빈 쓰기 기록은 부딪침이 아니다 → 그냥 받아온다
    if (!M && L.kind === 'extra' && isEmptyExtra(L.value)) {
      pulls.push(key);
      continue;
    }
    if (localChanged && !serverChanged) pushes.push({ item: L, baseRev: S.r });
    else if (!localChanged && serverChanged) pulls.push(key);
    else conflicts.push(key);
  }

  // 6) 서버 내용 받기 (내려받을 것 + 부딪친 것)
  const fetched = new Map<string, { rev: number; value: unknown; form: unknown }>();
  const toFetch = [...pulls, ...conflicts];
  let fetchedCount = 0;
  while (toFetch.length > 0) {
    const chunk = toFetch.splice(0, 20);
    const { data } = await api({ action: 'get', keys: chunk });
    const pending = Array.isArray(data.pending) ? data.pending.filter((k): k is string => typeof k === 'string') : [];
    toFetch.unshift(...pending);
    for (const raw of Array.isArray(data.items) ? data.items : []) {
      const it = raw as { k?: string; r?: number; data?: string | null };
      if (typeof it.k !== 'string' || typeof it.data !== 'string') continue;
      fetchedCount += 1;
      progress(`받아오는 중… (${fetchedCount})`);
      const parts = splitKey(it.k);
      if (!parts) continue;
      let form: unknown;
      try {
        form = JSON.parse(it.data);
      } catch {
        continue;
      }
      // 그림 이름표 → 그림 (이 기기에 있으면 그대로, 없으면 서버에서)
      const refs = new Set<string>();
      walkStrings(form, (s) => {
        if (s.startsWith(IMAGE_REF_PREFIX)) refs.add(s.slice(IMAGE_REF_PREFIX.length));
      });
      const resolved = new Map<string, string>();
      let missingImage = false;
      for (const h of refs) {
        const here = localByImageHash.get(h);
        if (here) {
          resolved.set(h, here);
          continue;
        }
        try {
          const img = await api({ action: 'imgGet', hash: h });
          if (typeof img.data.data === 'string') {
            resolved.set(h, img.data.data);
            localByImageHash.set(h, img.data.data);
          } else missingImage = true;
        } catch (error) {
          if (error instanceof SyncError && error.offline) throw error;
          missingImage = true;
        }
      }
      if (missingImage) {
        result.postponed += 1;
        continue;
      }
      const restored = mapStrings(form, (s) =>
        s.startsWith(IMAGE_REF_PREFIX) ? resolved.get(s.slice(IMAGE_REF_PREFIX.length)) ?? s : s
      );
      const value = normalizeRemote(parts.kind, parts.id, restored);
      if (value === null || value === undefined) continue;
      // 이름표(키)와 내용 속 id 가 다르면 다른 책을 덮어쓸 수 있으니 받지 않는다
      if (parts.kind !== 'extra') {
        const innerId = parts.kind === 'lesson' ? (value as LessonProgress).lessonId : (value as { id?: string }).id;
        if (innerId !== parts.id) {
          result.postponed += 1;
          continue;
        }
      }
      fetched.set(it.k, { rev: typeof it.r === 'number' ? it.r : 0, value, form });
    }
    if (data.items === undefined) break;
  }

  // 받은 값의 지문은 '이 기기에서 정리한 뒤' 모양으로 다시 센다 (다음 맞추기에서 헛바뀜이 없게)
  const hashOfValue = async (value: unknown): Promise<string> => {
    const form = mapStrings(value, (s) => {
      if (!isBigImage(s)) return s;
      const known = images.get(s);
      if (known) return `${IMAGE_REF_PREFIX}${known.hash}`;
      for (const [h, original] of localByImageHash) if (original === s) return `${IMAGE_REF_PREFIX}${h}`;
      return s;
    });
    return sha256Hex(stableStringify(form));
  };

  const ops: RemoteOp[] = [];
  const opMeta = new Map<string, ItemMeta>();

  for (const key of pulls) {
    const got = fetched.get(key);
    const parts = splitKey(key);
    if (!got || !parts) continue;
    const L = local.get(key);
    ops.push({ key, kind: parts.kind, id: parts.id, value: got.value, expected: L?.value });
    opMeta.set(key, { r: got.rev, h: await hashOfValue(got.value) });
  }

  // 7) 부딪친 항목 정리
  const stashes: { key: string; data: string }[] = [];
  for (const key of conflicts) {
    const got = fetched.get(key);
    const L = local.get(key);
    const parts = splitKey(key);
    if (!got || !L || !parts) continue;
    result.conflicts += 1;
    let merged: unknown;
    let localLost = false;
    if (parts.kind === 'book') {
      const m = mergeBooks(L.value as StoryBook, got.value as StoryBook);
      merged = normalizeBook(m.merged);
      localLost = m.localLost;
    } else if (parts.kind === 'lesson') {
      const lv = L.value as LessonProgress;
      const rv = got.value as LessonProgress;
      localLost = timeOf(rv.updatedAt) > timeOf(lv.updatedAt);
      merged = localLost ? rv : lv;
    } else if (parts.kind === 'extra') {
      merged = mergeExtra(parts.id as ExtraName, L.value, got.value);
    } else {
      // 캐릭터·세계관: 고친 때를 기록하지 않아 지금 쓰는 기기 것을 쓴다 (서버 것은 보관함으로)
      merged = L.value;
    }
    if (localLost && L.formText && !imageBlocked.has(key)) stashes.push({ key, data: L.formText });

    const mergedHash = await hashOfValue(merged);
    if (merged !== L.value) {
      ops.push({ key, kind: parts.kind, id: parts.id, value: merged, expected: L.value });
    }
    if (mergedHash === (await hashOfValue(got.value))) {
      opMeta.set(key, { r: got.rev, h: mergedHash });
    } else {
      // 합친 결과를 서버에 올린다 (서버의 직전 판은 서버 보관함으로 들어간다)
      const form = mapStrings(merged, (s) => {
        if (!isBigImage(s)) return s;
        const known = images.get(s);
        if (known) return `${IMAGE_REF_PREFIX}${known.hash}`;
        for (const [h, original] of localByImageHash) if (original === s) return `${IMAGE_REF_PREFIX}${h}`;
        return s;
      });
      const formText = stableStringify(form);
      pushes.push({
        item: {
          ...L,
          value: merged,
          form,
          formText,
          hash: mergedHash,
          updatedAt: (merged as { updatedAt?: string }).updatedAt ?? L.updatedAt,
        },
        baseRev: got.rev,
      });
    }
  }

  // 8) 책을 한꺼번에 여러 권 지우게 되면 확인한다
  const bookTitle = (key: string, item?: LocalItem) =>
    (item?.value as StoryBook | undefined)?.title ?? splitKey(key)?.id ?? key;
  const deletingBooks = [
    ...localDeletes.filter((d) => d.key.startsWith('book:') && !d.item.isSample).map((d) => bookTitle(d.key, d.item)),
    ...tombstones.filter((t) => t.key.startsWith('book:') && !SAMPLE_IDS.has(t.key)).map((t) => t.title),
  ];
  let allowDeletes = true;
  if (deletingBooks.length >= BIG_DELETE_BOOKS) {
    allowDeletes = deps.confirmDeletes ? deps.confirmDeletes(deletingBooks) : false;
    if (!allowDeletes) result.heldDeletes = deletingBooks.length;
  }
  if (allowDeletes) {
    for (const d of localDeletes) {
      ops.push({ key: d.key, kind: d.item.kind, id: d.item.id, value: null, expected: d.item.value });
      opMeta.set(d.key, { r: d.rev, h: d.h });
    }
  }

  // 9) 올리기
  const deletedHash = await sha256Hex('deleted');
  const totalPush = pushes.length + (allowDeletes ? tombstones.length : 0);
  let pushCount = 0;
  for (const { item, baseRev } of pushes) {
    if (imageBlocked.has(item.key)) {
      result.postponed += 1;
      continue;
    }
    pushCount += 1;
    progress(`올리는 중… (${pushCount}/${totalPush})`);
    const { status, data } = await api({
      action: 'put',
      key: item.key,
      baseRev,
      hash: item.hash,
      updatedAt: item.updatedAt || new Date().toISOString(),
      data: item.formText,
    });
    if (status === 409) {
      result.postponed += 1; // 그사이 다른 기기가 올렸다 → 다음 맞추기에서 합친다
      opMeta.delete(item.key);
      continue;
    }
    if (typeof data.rev === 'number') {
      meta[item.key] = { r: data.rev, h: item.hash! };
      if (opMeta.has(item.key)) opMeta.set(item.key, { r: data.rev, h: item.hash! });
      result.pushed += 1;
    }
  }
  if (allowDeletes) {
    for (const t of tombstones) {
      pushCount += 1;
      progress(`올리는 중… (${pushCount}/${totalPush})`);
      const { status, data } = await api({
        action: 'put',
        key: t.key,
        baseRev: t.baseRev,
        hash: deletedHash,
        deleted: true,
      });
      if (status === 409) {
        result.postponed += 1;
        continue;
      }
      if (typeof data.rev === 'number') {
        meta[t.key] = { r: data.rev, h: deletedHash };
        result.pushed += 1;
      }
    }
  }
  for (const s of stashes) {
    try {
      await api({ action: 'stash', key: s.key, data: s.data });
    } catch (error) {
      if (error instanceof SyncError && error.offline) throw error;
    }
  }

  // 10) 이 기기에 쓰기
  if (ops.length > 0) {
    progress('이 기기에 저장하는 중…');
    const applied = await deps.applyRemote(ops);
    for (const op of ops) {
      if (!applied.has(op.key)) {
        result.postponed += 1;
        continue;
      }
      const m = opMeta.get(op.key);
      if (m) meta[op.key] = m;
      if (op.value === null) result.removedHere += 1;
      else if (pulls.includes(op.key)) result.pulled += 1;
    }
  }

  saveMeta(meta);
  return result;
}

/** 결과를 짧은 한국어 한 줄로 */
export function describeSyncResult(r: SyncResult): string {
  const parts: string[] = [];
  if (r.pulled > 0) parts.push(`${r.pulled}개 받아옴`);
  if (r.pushed > 0) parts.push(`${r.pushed}개 올림`);
  if (r.removedHere > 0) parts.push(`${r.removedHere}개 지움`);
  if (r.conflicts > 0) parts.push(`두 기기에서 고친 ${r.conflicts}개는 최근 것으로 맞추고 다른 판은 보관함`);
  let line = parts.length > 0 ? `서버와 맞췄어요: ${parts.join(', ')}.` : '서버와 맞췄어요. 바뀐 것은 없어요.';
  if (r.heldDeletes > 0) {
    line += ` 책 ${r.heldDeletes}권을 지우는 변경은 하지 않았어요. 설정에서 「지금 서버와 맞추기」를 눌러 확인해 주세요.`;
  }
  if (r.postponed > 0) line += ` ${r.postponed}개는 다음에 다시 맞출게요.`;
  return line;
}
