/**
 * 새 버전에서 더한 쓰기 기록 (점검표·다시 쓰기, 졸업 작품 노트, 오늘의 10분, 투고 기록장).
 *
 * IndexedDB 구조(버전 1)는 그대로 두고 localStorage 에 따로 담는다.
 * 같은 주소의 /v1/ (보관해 둔 이전 버전)이 같은 IndexedDB 를 열어도
 * 이 기록은 건드리지 못하게 하려는 것.
 */
import type {
  DailyEntry,
  GraduationNote,
  LessonNote,
  PracticeCriterion,
  PracticeDraft,
  PracticeFeedback,
  PracticeLevel,
  PracticePiece,
  SubmissionMode,
  SubmissionRecord,
  SubmissionStatus,
  WritingExtras,
} from '../types';

const KEYS = {
  lessonNotes: 'byeolsup-atelier-lesson-notes',
  graduation: 'byeolsup-atelier-graduation',
  daily: 'byeolsup-atelier-daily',
  submissions: 'byeolsup-atelier-submissions',
  practice: 'byeolsup-atelier-practice',
} as const;

/** 연습 글 한 편에 남기는 판 수 (초고·2고·3고) */
export const MAX_PRACTICE_DRAFTS = 3;
const MAX_PRACTICE_PIECES = 200;

export const MAX_REVISIONS = 3;

export const EMPTY_GRADUATION: GraduationNote = {
  title: '나의 졸업 작품',
  entries: {},
};

export const EMPTY_EXTRAS: WritingExtras = {
  lessonNotes: {},
  graduation: EMPTY_GRADUATION,
  daily: [],
  submissions: [],
  practice: [],
};

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function optStr(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeLessonNote(raw: unknown): LessonNote | null {
  if (!isObject(raw)) return null;
  const checks = Array.isArray(raw.checks) ? raw.checks.map((c) => c === true) : [];
  const revisions = Array.isArray(raw.revisions)
    ? raw.revisions
        .filter(isObject)
        .map((r) => ({ text: str(r.text), savedAt: str(r.savedAt) || new Date().toISOString() }))
        .filter((r) => r.text.trim())
        .slice(-MAX_REVISIONS)
    : [];
  return { checks, revisions };
}

function normalizeLessonNotes(raw: unknown): Record<string, LessonNote> {
  if (!isObject(raw)) return {};
  const out: Record<string, LessonNote> = {};
  for (const [id, value] of Object.entries(raw)) {
    const note = normalizeLessonNote(value);
    if (note) out[id] = note;
  }
  return out;
}

function normalizeGraduation(raw: unknown): GraduationNote {
  if (!isObject(raw)) return { ...EMPTY_GRADUATION, entries: {} };
  const entries: GraduationNote['entries'] = {};
  if (isObject(raw.entries)) {
    for (const [id, value] of Object.entries(raw.entries)) {
      if (isObject(value) && str(value.text).trim()) {
        entries[id] = { text: str(value.text), addedAt: str(value.addedAt) || new Date().toISOString() };
      }
    }
  }
  return {
    title: str(raw.title).trim() || EMPTY_GRADUATION.title,
    entries,
    transferredBookId: optStr(raw.transferredBookId),
  };
}

function normalizeDaily(raw: unknown): DailyEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObject)
    .map((d) => ({
      id: str(d.id) || `daily-${Math.random().toString(36).slice(2, 8)}`,
      date: /^\d{4}-\d{2}-\d{2}$/.test(str(d.date)) ? str(d.date) : todayKey(),
      kind: d.kind === 'copy' ? ('copy' as const) : ('prompt' as const),
      prompt: str(d.prompt),
      text: str(d.text),
      createdAt: str(d.createdAt) || new Date().toISOString(),
    }))
    .filter((d) => d.text.trim());
}

const VALID_STATUS = new Set<SubmissionStatus>([
  'preparing',
  'submitted',
  'waiting',
  'accepted',
  'rejected',
]);

function normalizeSubmissions(raw: unknown): SubmissionRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObject).map((r) => {
    const now = new Date().toISOString();
    return {
      id: str(r.id) || `sub-${Math.random().toString(36).slice(2, 8)}`,
      bookId: optStr(r.bookId),
      bookTitle: str(r.bookTitle),
      target: str(r.target),
      kind: (r.kind === 'publisher' ? 'publisher' : 'contest') as SubmissionMode,
      status: VALID_STATUS.has(r.status as SubmissionStatus)
        ? (r.status as SubmissionStatus)
        : 'preparing',
      deadline: optStr(r.deadline),
      submittedAt: optStr(r.submittedAt),
      resultDate: optStr(r.resultDate),
      guidelines: str(r.guidelines),
      notes: str(r.notes),
      createdAt: str(r.createdAt) || now,
      updatedAt: str(r.updatedAt) || now,
    };
  });
}

const CRITERIA = new Set<PracticeCriterion>([
  'opening',
  'childEye',
  'agency',
  'showing',
  'leaveToArt',
  'rhythm',
  'pageTurn',
  'ending',
]);
const LEVELS = new Set<PracticeLevel>(['notyet', 'almost', 'good']);

function normalizePracticeFeedback(raw: unknown): PracticeFeedback | undefined {
  if (!isObject(raw)) return undefined;
  const marks = Array.isArray(raw.marks)
    ? raw.marks
        .filter(isObject)
        .filter((m) => CRITERIA.has(m.criterion as PracticeCriterion) && LEVELS.has(m.level as PracticeLevel))
        .map((m) => ({
          criterion: m.criterion as PracticeCriterion,
          level: m.level as PracticeLevel,
          note: str(m.note),
        }))
    : [];
  const underlines = Array.isArray(raw.underlines)
    ? raw.underlines
        .filter(isObject)
        .map((u) => ({ quote: str(u.quote), question: str(u.question) }))
        .filter((u) => u.question.trim())
    : [];
  return {
    createdAt: str(raw.createdAt) || new Date().toISOString(),
    marks,
    underlines,
    praise: str(raw.praise),
    nextFocus: str(raw.nextFocus),
    generatedBy: raw.generatedBy === 'gemini' || raw.generatedBy === 'openai' ? raw.generatedBy : 'demo',
  };
}

function normalizePracticeDraft(raw: unknown): PracticeDraft | null {
  if (!isObject(raw)) return null;
  const selfMarks: PracticeDraft['selfMarks'] = {};
  if (isObject(raw.selfMarks)) {
    for (const [k, v] of Object.entries(raw.selfMarks)) {
      if (CRITERIA.has(k as PracticeCriterion) && LEVELS.has(v as PracticeLevel)) {
        selfMarks[k as PracticeCriterion] = v as PracticeLevel;
      }
    }
  }
  return {
    text: str(raw.text),
    savedAt: str(raw.savedAt) || new Date().toISOString(),
    selfMarks,
    feedback: normalizePracticeFeedback(raw.feedback),
  };
}

function normalizePractice(raw: unknown): PracticePiece[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isObject)
    .map((p) => {
      const now = new Date().toISOString();
      const drafts = Array.isArray(p.drafts)
        ? p.drafts
            .map(normalizePracticeDraft)
            .filter((d): d is PracticeDraft => d !== null)
            .slice(0, MAX_PRACTICE_DRAFTS)
        : [];
      return {
        id: str(p.id) || `practice-${Math.random().toString(36).slice(2, 8)}`,
        exerciseId: str(p.exerciseId) || 'free',
        title: str(p.title) || '연습 글',
        drafts: drafts.length ? drafts : [{ text: '', savedAt: now, selfMarks: {} }],
        createdAt: str(p.createdAt) || now,
        updatedAt: str(p.updatedAt) || now,
        finished: p.finished === true ? true : undefined,
        sentToBookId: optStr(p.sentToBookId),
      };
    })
    .slice(0, MAX_PRACTICE_PIECES);
}

/** 백업 파일·localStorage 어디서 왔든 같은 모양으로 맞춘다 */
export function normalizeExtras(raw: unknown): WritingExtras {
  if (!isObject(raw)) return { ...EMPTY_EXTRAS, graduation: { ...EMPTY_GRADUATION, entries: {} } };
  return {
    lessonNotes: normalizeLessonNotes(raw.lessonNotes),
    graduation: normalizeGraduation(raw.graduation),
    daily: normalizeDaily(raw.daily),
    submissions: normalizeSubmissions(raw.submissions),
    practice: normalizePractice(raw.practice),
  };
}

function readKey(key: string): unknown {
  if (typeof window === 'undefined' || !window.localStorage) return undefined;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch (error) {
    console.warn(`[extraStorage] ${key} 읽기 실패:`, error);
    return undefined;
  }
}

/** 저장 실패는 던진다 (스토어가 사용자에게 알림) */
function writeKey(key: string, value: unknown): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function loadExtras(): WritingExtras {
  return normalizeExtras({
    lessonNotes: readKey(KEYS.lessonNotes),
    graduation: readKey(KEYS.graduation),
    daily: readKey(KEYS.daily),
    submissions: readKey(KEYS.submissions),
    practice: readKey(KEYS.practice),
  });
}

export function saveLessonNotes(notes: Record<string, LessonNote>): void {
  writeKey(KEYS.lessonNotes, notes);
}

export function saveGraduation(note: GraduationNote): void {
  writeKey(KEYS.graduation, note);
}

export function saveDaily(entries: DailyEntry[]): void {
  writeKey(KEYS.daily, entries);
}

export function saveSubmissions(records: SubmissionRecord[]): void {
  writeKey(KEYS.submissions, records);
}

export function savePractice(pieces: PracticePiece[]): void {
  writeKey(KEYS.practice, pieces.slice(0, MAX_PRACTICE_PIECES));
}

export function saveAllExtras(extras: WritingExtras): void {
  saveLessonNotes(extras.lessonNotes);
  saveGraduation(extras.graduation);
  saveDaily(extras.daily);
  saveSubmissions(extras.submissions);
  savePractice(extras.practice);
}

// --- 날짜 도우미 (이 기기 시간 기준) ---
export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 이번 주 월요일~일요일 날짜 키 7개 */
export function thisWeekKeys(now = new Date()): string[] {
  const day = now.getDay(); // 0=일
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  return Array.from({ length: 7 }, (_, i) =>
    todayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i))
  );
}

/** 이번 주에 10분 쓰기를 한 날 수 */
export function countWritingDaysThisWeek(daily: DailyEntry[], now = new Date()): number {
  const week = new Set(thisWeekKeys(now));
  return new Set(daily.filter((d) => week.has(d.date)).map((d) => d.date)).size;
}

export const WEEKLY_GOAL_DAYS = 3;

/** 같은 원고를 동시에 낸 곳(낸 뒤 결과 기다리는 중)이 둘 이상이면 그 책 id 목록 */
export function findDuplicateSubmissions(records: SubmissionRecord[]): Set<string> {
  const active = records.filter(
    (r) => r.bookId && (r.status === 'submitted' || r.status === 'waiting')
  );
  const counts = new Map<string, number>();
  for (const r of active) counts.set(r.bookId!, (counts.get(r.bookId!) ?? 0) + 1);
  return new Set([...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id));
}
