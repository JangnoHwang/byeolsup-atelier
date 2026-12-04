import { normalizeExtras } from './extraStorage';
import type {
  AgeGroup,
  ArtStyleId,
  AtelierState,
  AuthorSettings,
  BookVersion,
  CharacterCard,
  SubmissionInfo,
  LessonProgress,
  StoryBook,
  StoryPage,
  WorldCard,
} from '../types';

const DB_NAME = 'byeolsup-atelier-db';
const DB_VERSION = 1;
const SETTINGS_STORAGE_KEY = 'byeolsup-atelier-settings';

const STORES = {
  books: 'books',
  characters: 'characters',
  worlds: 'worlds',
  lessonProgress: 'lessonProgress',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

export const DEFAULT_SETTINGS: AuthorSettings = {
  authorName: '별숲 작가',
  defaultAgeGroup: 'kindergarten',
  defaultArtStyle: 'watercolor',
  provider: 'demo',
  geminiApiKey: '',
  geminiUseFamilyProxy: false,
  familyPin: '',
  familyProxyBaseUrl: '',
  geminiTextModel: 'gemini-3.8-flash',
  geminiImageModel: 'gemini-3.1-flash-image',
  openaiApiKey: '',
  openaiTextModel: 'gpt-4o-mini',
  openaiImageModel: 'gpt-image-1',
  ttsRate: 0.95,
  ttsVoicePreset: 'gentle-mom',
  theme: 'paper',
};

function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBAvailable()) {
      reject(new Error('IndexedDB를 사용할 수 없는 환경입니다.'));
      return;
    }

    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.books)) {
          db.createObjectStore(STORES.books, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.characters)) {
          db.createObjectStore(STORES.characters, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.worlds)) {
          db.createObjectStore(STORES.worlds, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.lessonProgress)) {
          db.createObjectStore(STORES.lessonProgress, { keyPath: 'lessonId' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error ?? new Error('IndexedDB 열기에 실패했습니다.'));
      };

      request.onblocked = () => {
        reject(new Error('IndexedDB 연결이 다른 탭에 의해 차단되었습니다.'));
      };
    } catch (error) {
      reject(error instanceof Error ? error : new Error('IndexedDB 초기화 오류'));
    }
  });
}

/** 저장·읽기 실패를 화면에 알릴 때 쓰는 오류 (원래 오류는 cause 에 보관) */
export class StorageError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'StorageError';
  }
}

export const STORAGE_WRITE_FAILED_MESSAGE =
  '저장하지 못했어요. 휴대폰 저장 공간을 확인하고 백업을 내려받아 주세요.';
export const STORAGE_READ_FAILED_MESSAGE =
  '저장된 작품을 읽지 못했어요. 앱을 새로고침해 보고, 그래도 안 되면 백업을 내려받아 주세요.';

/**
 * 읽기 실패는 오류를 던진다 (빈 목록과 구분하기 위해).
 * IndexedDB 자체가 없는 환경만 빈 목록을 돌려준다.
 */
async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  if (!isIndexedDBAvailable()) return [];
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db!.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error(`${storeName} 조회 실패`));
    });
  } catch (error) {
    console.warn(`[storage] ${storeName} 읽기 중 오류:`, error);
    throw new StorageError(STORAGE_READ_FAILED_MESSAGE, error);
  } finally {
    db?.close();
  }
}

async function putInStore<T>(storeName: StoreName, item: T): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`${storeName} 저장 실패`));
      tx.onabort = () => reject(tx.error ?? new Error(`${storeName} 저장 중단`));
    });
  } catch (error) {
    console.warn(`[storage] ${storeName} 저장 중 오류:`, error);
    throw new StorageError(STORAGE_WRITE_FAILED_MESSAGE, error);
  } finally {
    db?.close();
  }
}

async function deleteFromStore(storeName: StoreName, key: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`${storeName} 삭제 실패`));
      tx.onabort = () => reject(tx.error ?? new Error(`${storeName} 삭제 중단`));
    });
  } catch (error) {
    console.warn(`[storage] ${storeName} 삭제 중 오류:`, error);
    throw new StorageError(STORAGE_WRITE_FAILED_MESSAGE, error);
  } finally {
    db?.close();
  }
}

async function replaceStoreItems<T>(storeName: StoreName, items: T[]): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`${storeName} 일괄 동기화 실패`));
      tx.onabort = () => reject(tx.error ?? new Error(`${storeName} 일괄 동기화 중단`));
    });
  } catch (error) {
    console.warn(`[storage] ${storeName} 일괄 동기화 중 오류:`, error);
    throw new StorageError(STORAGE_WRITE_FAILED_MESSAGE, error);
  } finally {
    db?.close();
  }
}

// --- 데이터 정규화 (백업 불러오기·IndexedDB 읽기 공통) ---
const VALID_AGE_GROUPS = new Set<AgeGroup>(['toddler', 'kindergarten', 'elementary']);
const VALID_ART_STYLES = new Set<ArtStyleId>([
  'watercolor',
  'pastel',
  'colored-pencil',
  'paper-collage',
  'gouache',
]);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function normalizePage(raw: unknown, index: number): StoryPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  return {
    ...(p as Partial<StoryPage>),
    id: asString(p.id).trim() || makeId(`page-${index + 1}`),
    pageNumber:
      typeof p.pageNumber === 'number' && Number.isFinite(p.pageNumber) ? p.pageNumber : index + 1,
    text: asString(p.text),
    sceneDescription: asString(p.sceneDescription),
    imagePrompt: asString(p.imagePrompt),
    imageUrl: asOptionalString(p.imageUrl),
    isSketch: p.isSketch === true ? true : undefined,
    aiAssisted: p.aiAssisted === true ? true : undefined,
    referenceText: asOptionalString(p.referenceText),
    narrationNote: asString(p.narrationNote),
    illustrationStyle: VALID_ART_STYLES.has(p.illustrationStyle as ArtStyleId)
      ? (p.illustrationStyle as ArtStyleId)
      : undefined,
  };
}

function normalizeSubmissionInfo(raw: unknown): SubmissionInfo | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const s = raw as Record<string, unknown>;
  return {
    mode: s.mode === 'publisher' ? 'publisher' : 'contest',
    category: s.category === 'short-story' ? 'short-story' : 'picture-book',
    realName: asString(s.realName),
    penName: asString(s.penName),
    contact: asString(s.contact),
    intent: asString(s.intent),
    synopsis: asString(s.synopsis),
    authorBio: asString(s.authorBio),
  };
}

function normalizeVersions(raw: unknown): BookVersion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object')
    .map((v) => ({
      id: asString(v.id) || makeId('ver'),
      savedAt: asString(v.savedAt) || new Date().toISOString(),
      label: asString(v.label),
      title: asString(v.title),
      pages: (Array.isArray(v.pages) ? v.pages : [])
        .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
        .map((p, i) => ({
          pageNumber:
            typeof p.pageNumber === 'number' && Number.isFinite(p.pageNumber) ? p.pageNumber : i + 1,
          text: asString(p.text),
        })),
    }));
  return list.length > 0 ? list : undefined;
}

/** 빠지거나 잘못된 책 필드를 기본값으로 채운다. 책으로 볼 수 없으면 null */
export function normalizeBook(raw: unknown): StoryBook | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.title !== 'string' && !Array.isArray(b.pages)) return null;

  const now = new Date().toISOString();
  const artStyle = VALID_ART_STYLES.has(b.artStyle as ArtStyleId)
    ? (b.artStyle as ArtStyleId)
    : 'watercolor';
  let pages = (Array.isArray(b.pages) ? b.pages : [])
    .map((p, idx) => normalizePage(p, idx))
    .filter((p): p is StoryPage => p !== null);
  if (pages.length === 0) {
    pages = [
      {
        id: makeId('page-1'),
        pageNumber: 1,
        text: '',
        sceneDescription: '',
        imagePrompt: '',
        narrationNote: '',
      },
    ];
  }

  const createdAt = asString(b.createdAt) || now;
  return {
    ...(b as Partial<StoryBook>),
    id: asString(b.id).trim() || makeId('book'),
    title: asString(b.title).trim() || '제목 없는 동화',
    subtitle: asString(b.subtitle),
    authorName: asString(b.authorName).trim() || DEFAULT_SETTINGS.authorName,
    ageGroup: VALID_AGE_GROUPS.has(b.ageGroup as AgeGroup)
      ? (b.ageGroup as AgeGroup)
      : 'kindergarten',
    artStyle,
    theme: asString(b.theme),
    moral: asString(b.moral),
    seriesName: asOptionalString(b.seriesName),
    seriesOrder:
      typeof b.seriesOrder === 'number' && Number.isFinite(b.seriesOrder) ? b.seriesOrder : undefined,
    characterIds: asStringArray(b.characterIds),
    worldIds: asStringArray(b.worldIds),
    characterBiblePrompt: asString(b.characterBiblePrompt),
    coverImageUrl: asOptionalString(b.coverImageUrl),
    dedication: asOptionalString(b.dedication),
    pages,
    createdAt,
    updatedAt: asString(b.updatedAt) || createdAt,
    isSample: b.isSample === true ? true : undefined,
    submission: normalizeSubmissionInfo(b.submission),
    versions: normalizeVersions(b.versions),
    outlineNote: asOptionalString(b.outlineNote),
  };
}

export function normalizeCharacter(raw: unknown): CharacterCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.id !== 'string' || typeof c.name !== 'string') return null;
  return {
    ...(c as Partial<CharacterCard>),
    id: c.id,
    name: c.name,
    role: asString(c.role),
    ageOrSpecies: asString(c.ageOrSpecies),
    personality: asStringArray(c.personality),
    flaw: asString(c.flaw),
    desire: asString(c.desire),
    catchphrase: asString(c.catchphrase),
    visualTraitsKo: asString(c.visualTraitsKo),
    visualTraitsEn: asString(c.visualTraitsEn),
    createdAt: asString(c.createdAt) || new Date().toISOString(),
  };
}

export function normalizeWorld(raw: unknown): WorldCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const w = raw as Record<string, unknown>;
  if (typeof w.id !== 'string' || typeof w.name !== 'string') return null;
  return {
    ...(w as Partial<WorldCard>),
    id: w.id,
    name: w.name,
    seasonOrTime: asString(w.seasonOrTime),
    visualCue: asString(w.visualCue),
    soundCue: asString(w.soundCue),
    scentCue: asString(w.scentCue),
    magicRule: asString(w.magicRule),
    colorPalette: asStringArray(w.colorPalette),
    description: asString(w.description),
    createdAt: asString(w.createdAt) || new Date().toISOString(),
  };
}

export function normalizeLessonProgress(raw: unknown): LessonProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const l = raw as Record<string, unknown>;
  if (typeof l.lessonId !== 'string' || !l.lessonId) return null;
  return {
    lessonId: l.lessonId,
    completed: l.completed === true,
    practiceText: asString(l.practiceText),
    lastFeedback: asOptionalString(l.lastFeedback),
    updatedAt: asString(l.updatedAt) || new Date().toISOString(),
  };
}

function normalizeList<T>(list: unknown[], fn: (raw: unknown) => T | null): T[] {
  return list.map(fn).filter((item): item is T => item !== null);
}

// --- Books CRUD & Sync ---
export async function getAllBooks(): Promise<StoryBook[]> {
  const raw = await getAllFromStore<unknown>(STORES.books);
  return normalizeList(raw, normalizeBook);
}

export async function saveBook(book: StoryBook): Promise<void> {
  await putInStore(STORES.books, book);
}

export async function deleteBook(id: string): Promise<void> {
  await deleteFromStore(STORES.books, id);
}

export async function syncBooks(books: StoryBook[]): Promise<void> {
  await replaceStoreItems(STORES.books, books);
}

// --- Characters CRUD & Sync ---
export async function getAllCharacters(): Promise<CharacterCard[]> {
  const raw = await getAllFromStore<unknown>(STORES.characters);
  return normalizeList(raw, normalizeCharacter);
}

export async function saveCharacter(character: CharacterCard): Promise<void> {
  await putInStore(STORES.characters, character);
}

export async function deleteCharacter(id: string): Promise<void> {
  await deleteFromStore(STORES.characters, id);
}

export async function syncCharacters(characters: CharacterCard[]): Promise<void> {
  await replaceStoreItems(STORES.characters, characters);
}

// --- Worlds CRUD & Sync ---
export async function getAllWorlds(): Promise<WorldCard[]> {
  const raw = await getAllFromStore<unknown>(STORES.worlds);
  return normalizeList(raw, normalizeWorld);
}

export async function saveWorld(world: WorldCard): Promise<void> {
  await putInStore(STORES.worlds, world);
}

export async function deleteWorld(id: string): Promise<void> {
  await deleteFromStore(STORES.worlds, id);
}

export async function syncWorlds(worlds: WorldCard[]): Promise<void> {
  await replaceStoreItems(STORES.worlds, worlds);
}

// --- LessonProgress CRUD & Sync ---
export async function getAllLessonProgress(): Promise<Record<string, LessonProgress>> {
  const list = await getAllFromStore<unknown>(STORES.lessonProgress);
  const record: Record<string, LessonProgress> = {};
  for (const item of normalizeList(list, normalizeLessonProgress)) {
    record[item.lessonId] = item;
  }
  return record;
}

export async function saveLessonProgress(progress: LessonProgress): Promise<void> {
  await putInStore(STORES.lessonProgress, progress);
}

export async function deleteLessonProgress(lessonId: string): Promise<void> {
  await deleteFromStore(STORES.lessonProgress, lessonId);
}

export async function syncLessonProgress(
  progressMap: Record<string, LessonProgress>
): Promise<void> {
  await replaceStoreItems(STORES.lessonProgress, Object.values(progressMap));
}

// --- Full Atelier DB Sync Helpers ---
export async function loadAtelierCollections(): Promise<Omit<AtelierState, 'settings'>> {
  const [books, characters, worlds, lessonProgress] = await Promise.all([
    getAllBooks(),
    getAllCharacters(),
    getAllWorlds(),
    getAllLessonProgress(),
  ]);
  return { books, characters, worlds, lessonProgress };
}

export async function syncAtelierCollections(
  state: Omit<AtelierState, 'settings'>
): Promise<void> {
  await Promise.all([
    syncBooks(state.books),
    syncCharacters(state.characters),
    syncWorlds(state.worlds),
    syncLessonProgress(state.lessonProgress),
  ]);
}

/**
 * 오류 화면에서 쓰는 비상 백업: IndexedDB 에 들어 있는 그대로(정규화 없이) JSON 으로 만든다.
 * 한 저장소를 못 읽어도 나머지는 담는다. 비밀값(설정)은 넣지 않는다.
 */
export async function exportRawDatabaseJson(): Promise<string> {
  const data: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const name of Object.values(STORES)) {
    try {
      data[name] = await getAllFromStore<unknown>(name);
    } catch (error) {
      data[name] = [];
      errors.push(`${name}: ${error instanceof Error && error.cause instanceof Error ? error.cause.message : '읽기 실패'}`);
    }
  }
  // 불러오기 형식에 맞게 lessonProgress 는 lessonId 로 묶는다
  const progressList = Array.isArray(data.lessonProgress) ? data.lessonProgress : [];
  const progress: Record<string, unknown> = {};
  for (const item of progressList) {
    if (item && typeof item === 'object' && typeof (item as LessonProgress).lessonId === 'string') {
      progress[(item as LessonProgress).lessonId] = item;
    }
  }
  data.lessonProgress = progress;
  return JSON.stringify(
    {
      app: 'byeolsup-atelier',
      version: 1,
      exportedAt: new Date().toISOString(),
      emergency: true,
      readErrors: errors,
      data,
    },
    null,
    2
  );
}

// --- Settings (localStorage) ---
// 서비스가 끝났거나(또는 다른 모델로 넘겨지는) 옛 모델 — 저장돼 있으면 새 기본값으로 바꿈
const RETIRED_GEMINI_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3-pro-preview',
  'gemini-2.5-flash-image',
  'gemini-3-pro-image-preview',
  'imagen-3.0-generate-002',
  'imagen-4.0-generate-001',
  'imagen-4.0-ultra-generate-001',
  'imagen-4.0-fast-generate-001',
]);

function upgradeGeminiModel(model: unknown, fallback: string): string {
  if (typeof model !== 'string' || !model.trim()) return fallback;
  const trimmed = model.trim();
  if (RETIRED_GEMINI_MODELS.has(trimmed) || trimmed.startsWith('gemini-1.')) return fallback;
  return trimmed;
}

function sanitizeSettings(raw: unknown): AuthorSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  const src = raw as Partial<AuthorSettings>;
  const validProviders = new Set(['demo', 'gemini', 'openai']);
  const validAges = new Set(['toddler', 'kindergarten', 'elementary']);
  const validStyles = new Set([
    'watercolor',
    'pastel',
    'colored-pencil',
    'paper-collage',
    'gouache',
  ]);
  const validPresets = new Set(['gentle-mom', 'bright-child', 'calm-narrator']);
  const validThemes = new Set(['paper', 'blossom', 'moonlight']);

  const ttsRate =
    typeof src.ttsRate === 'number' && Number.isFinite(src.ttsRate)
      ? Math.min(2, Math.max(0.5, src.ttsRate))
      : DEFAULT_SETTINGS.ttsRate;

  return {
    authorName:
      typeof src.authorName === 'string' && src.authorName.trim()
        ? src.authorName.trim()
        : DEFAULT_SETTINGS.authorName,
    defaultAgeGroup:
      src.defaultAgeGroup && validAges.has(src.defaultAgeGroup)
        ? src.defaultAgeGroup
        : DEFAULT_SETTINGS.defaultAgeGroup,
    defaultArtStyle:
      src.defaultArtStyle && validStyles.has(src.defaultArtStyle)
        ? src.defaultArtStyle
        : DEFAULT_SETTINGS.defaultArtStyle,
    provider:
      src.provider && validProviders.has(src.provider)
        ? src.provider
        : DEFAULT_SETTINGS.provider,
    geminiApiKey:
      typeof src.geminiApiKey === 'string'
        ? src.geminiApiKey
        : DEFAULT_SETTINGS.geminiApiKey,
    geminiUseFamilyProxy:
      typeof src.geminiUseFamilyProxy === 'boolean'
        ? src.geminiUseFamilyProxy
        : DEFAULT_SETTINGS.geminiUseFamilyProxy,
    familyPin:
      typeof src.familyPin === 'string'
        ? src.familyPin
        : DEFAULT_SETTINGS.familyPin,
    familyProxyBaseUrl:
      typeof src.familyProxyBaseUrl === 'string'
        ? src.familyProxyBaseUrl
        : DEFAULT_SETTINGS.familyProxyBaseUrl,
    geminiTextModel: upgradeGeminiModel(src.geminiTextModel, DEFAULT_SETTINGS.geminiTextModel),
    geminiImageModel: upgradeGeminiModel(src.geminiImageModel, DEFAULT_SETTINGS.geminiImageModel),
    openaiApiKey:
      typeof src.openaiApiKey === 'string'
        ? src.openaiApiKey
        : DEFAULT_SETTINGS.openaiApiKey,
    openaiTextModel:
      typeof src.openaiTextModel === 'string' && src.openaiTextModel.trim()
        ? src.openaiTextModel
        : DEFAULT_SETTINGS.openaiTextModel,
    openaiImageModel:
      typeof src.openaiImageModel === 'string' && src.openaiImageModel.trim()
        ? src.openaiImageModel
        : DEFAULT_SETTINGS.openaiImageModel,
    ttsRate,
    ttsVoicePreset:
      src.ttsVoicePreset && validPresets.has(src.ttsVoicePreset)
        ? src.ttsVoicePreset
        : DEFAULT_SETTINGS.ttsVoicePreset,
    theme:
      src.theme && validThemes.has(src.theme)
        ? src.theme
        : DEFAULT_SETTINGS.theme,
  };
}

export function loadSettings(): AuthorSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSettings(parsed);
  } catch (error) {
    console.warn('[storage] 설정 불러오기 실패, 기본값 사용:', error);
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AuthorSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const merged = sanitizeSettings(settings);
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
  } catch (error) {
    console.warn('[storage] 설정 저장 실패:', error);
  }
}

// --- JSON Backup & Restore ---
interface ExportEnvelope {
  app: string;
  version: number;
  exportedAt: string;
  data: AtelierState;
}

export function exportAllDataAsJson(state: AtelierState): string {
  const envelope: ExportEnvelope = {
    app: 'byeolsup-atelier',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      books: Array.isArray(state.books) ? state.books : [],
      characters: Array.isArray(state.characters) ? state.characters : [],
      worlds: Array.isArray(state.worlds) ? state.worlds : [],
      lessonProgress: state.lessonProgress ?? {},
      extras: state.extras ? normalizeExtras(state.extras) : undefined,
      // 비밀값(API 키·가족 PIN)은 백업 파일에 넣지 않는다
      settings: {
        ...sanitizeSettings(state.settings),
        geminiApiKey: '',
        openaiApiKey: '',
        familyPin: '',
      },
    },
  };
  return JSON.stringify(envelope, null, 2);
}

/** 백업을 불러올 때 이 기기의 키·PIN·연결 방식은 그대로 둔다 (백업 값 무시) */
export function mergeImportedSettings(
  current: AuthorSettings,
  imported: AuthorSettings
): AuthorSettings {
  return {
    ...imported,
    geminiApiKey: current.geminiApiKey,
    openaiApiKey: current.openaiApiKey,
    familyPin: current.familyPin,
    familyProxyBaseUrl: current.familyProxyBaseUrl,
    provider: current.provider,
    geminiUseFamilyProxy: current.geminiUseFamilyProxy,
  };
}

const NOT_A_BACKUP_MESSAGE = '별숲 백업 파일이 아니에요. 파일을 다시 확인해 주세요.';

export function parseImportedJson(jsonText: string): AtelierState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error(NOT_A_BACKUP_MESSAGE);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error(NOT_A_BACKUP_MESSAGE);
  }

  const candidate =
    'data' in parsed &&
    parsed.data &&
    typeof parsed.data === 'object'
      ? (parsed.data as Record<string, unknown>)
      : (parsed as Record<string, unknown>);

  if (!Array.isArray(candidate.books)) {
    throw new Error(NOT_A_BACKUP_MESSAGE);
  }

  // 같은 id 가 두 번 나오면 뒤의 것에 새 id 를 준다 (IndexedDB 에서 덮어써 사라지지 않게)
  const seenBookIds = new Set<string>();
  const books = normalizeList(candidate.books, normalizeBook).map((book) => {
    if (seenBookIds.has(book.id)) {
      const copy = { ...book, id: makeId('book') };
      seenBookIds.add(copy.id);
      return copy;
    }
    seenBookIds.add(book.id);
    return book;
  });

  const characters = Array.isArray(candidate.characters)
    ? normalizeList(candidate.characters, normalizeCharacter)
    : [];

  const worlds = Array.isArray(candidate.worlds)
    ? normalizeList(candidate.worlds, normalizeWorld)
    : [];

  const rawProgress =
    candidate.lessonProgress && typeof candidate.lessonProgress === 'object'
      ? (candidate.lessonProgress as Record<string, unknown>)
      : {};

  const lessonProgress: Record<string, LessonProgress> = {};
  for (const val of Object.values(rawProgress)) {
    const item = normalizeLessonProgress(val);
    if (item) lessonProgress[item.lessonId] = item;
  }

  return {
    books,
    characters,
    worlds,
    lessonProgress,
    settings: sanitizeSettings(candidate.settings),
    // 예전 백업에는 없다 → undefined 면 이 기기의 기록을 그대로 둔다
    extras: candidate.extras ? normalizeExtras(candidate.extras) : undefined,
  };
}
