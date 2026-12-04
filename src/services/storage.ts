import type {
  AtelierState,
  AuthorSettings,
  CharacterCard,
  LessonProgress,
  StoryBook,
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
  geminiTextModel: 'gemini-2.5-flash',
  geminiImageModel: 'gemini-2.5-flash-image',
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
    return [];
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
  } finally {
    db?.close();
  }
}

// --- Books CRUD & Sync ---
export async function getAllBooks(): Promise<StoryBook[]> {
  return getAllFromStore<StoryBook>(STORES.books);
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
  return getAllFromStore<CharacterCard>(STORES.characters);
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
  return getAllFromStore<WorldCard>(STORES.worlds);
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
  const list = await getAllFromStore<LessonProgress>(STORES.lessonProgress);
  const record: Record<string, LessonProgress> = {};
  for (const item of list) {
    if (item && typeof item.lessonId === 'string') {
      record[item.lessonId] = item;
    }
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

// --- Settings (localStorage) ---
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
    geminiTextModel:
      typeof src.geminiTextModel === 'string' && src.geminiTextModel.trim()
        ? src.geminiTextModel
        : DEFAULT_SETTINGS.geminiTextModel,
    geminiImageModel:
      typeof src.geminiImageModel === 'string' && src.geminiImageModel.trim()
        ? src.geminiImageModel
        : DEFAULT_SETTINGS.geminiImageModel,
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
      settings: sanitizeSettings(state.settings),
    },
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseImportedJson(jsonText: string): AtelierState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('올바른 JSON 형식이 아닙니다. 백업 파일을 다시 확인해 주세요.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('백업 데이터 구조가 올바르지 않습니다.');
  }

  const candidate =
    'data' in parsed &&
    parsed.data &&
    typeof parsed.data === 'object'
      ? (parsed.data as Record<string, unknown>)
      : (parsed as Record<string, unknown>);

  const books = Array.isArray(candidate.books)
    ? (candidate.books.filter(
        (b): b is StoryBook =>
          Boolean(b) &&
          typeof b === 'object' &&
          typeof (b as StoryBook).id === 'string' &&
          typeof (b as StoryBook).title === 'string' &&
          Array.isArray((b as StoryBook).pages)
      ))
    : null;

  const characters = Array.isArray(candidate.characters)
    ? (candidate.characters.filter(
        (c): c is CharacterCard =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as CharacterCard).id === 'string' &&
          typeof (c as CharacterCard).name === 'string'
      ))
    : [];

  const worlds = Array.isArray(candidate.worlds)
    ? (candidate.worlds.filter(
        (w): w is WorldCard =>
          Boolean(w) &&
          typeof w === 'object' &&
          typeof (w as WorldCard).id === 'string' &&
          typeof (w as WorldCard).name === 'string'
      ))
    : [];

  if (!books) {
    throw new Error('동화책 목록(`books`)을 찾을 수 없는 백업 파일입니다.');
  }

  const rawProgress =
    candidate.lessonProgress && typeof candidate.lessonProgress === 'object'
      ? (candidate.lessonProgress as Record<string, unknown>)
      : {};

  const lessonProgress: Record<string, LessonProgress> = {};
  for (const [key, val] of Object.entries(rawProgress)) {
    if (val && typeof val === 'object' && typeof (val as LessonProgress).lessonId === 'string') {
      lessonProgress[key] = val as LessonProgress;
    }
  }

  return {
    books,
    characters,
    worlds,
    lessonProgress,
    settings: sanitizeSettings(candidate.settings),
  };
}
