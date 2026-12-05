/**
 * 그림책 완성 길잡이 (7단계)
 *
 * 1부 글 원고 완성: 1 원고 쓰기 → 2 전문가 합평 → 3 첨삭·퇴고 (여기서 글 원고로 투고할 수 있음)
 * 2부 더미북·그림책 만들기: 4 쪽 나누기 → 5 구도 회의 → 6 러프 더미북 → 7 완성 그림·투고
 *
 * 단계 기록은 책 안(book.journey)에 저장한다 → 서버 저장을 켜면 PC·휴대폰에서 똑같이 보인다.
 * IndexedDB 구조는 그대로다 (normalizeBook 이 모르는 칸을 지우지 않는다).
 */
import type {
  BookJourney,
  BookVersion,
  ExpertPoint,
  ExpertReview,
  LineEditItem,
  LineEditSet,
  JourneyStepId,
  MarketCheck,
  PageComposition,
  StoryBook,
} from '../types';

export interface JourneyStepInfo {
  id: JourneyStepId;
  part: 1 | 2;
  title: string;
  short: string;
  /** 무엇을 하는 단계인지 (2줄 안) */
  what: string;
  /** 끝났다는 기준 */
  doneWhen: string;
}

export const JOURNEY_PARTS = [
  { part: 1 as const, title: '1부 글 원고 완성', hint: '여기까지 하면 글 원고만으로 투고할 수 있어요' },
  { part: 2 as const, title: '2부 더미북·그림책 만들기', hint: '그림책 모양 시안(더미북)을 만들어요' },
];

export const JOURNEY_STEPS: JourneyStepInfo[] = [
  {
    id: 1,
    part: 1,
    title: '원고 쓰기',
    short: '쓰기',
    what: '아래 원고지에 이야기를 처음부터 끝까지 써요. 한 칸에 길게 써도 괜찮아요 — 쪽은 4단계에서 나눠요.',
    doneWhen: '처음부터 끝까지 이어지는 초고가 있어요.',
  },
  {
    id: 2,
    part: 1,
    title: '전문가 합평',
    short: '합평',
    what: '편집자·아트디렉터·출판 기획자 세 사람이 원고 전체를 읽고 평을 해요. 고칠 일 목록이 만들어져요.',
    doneWhen: '세 사람의 평과 고칠 일 목록이 나왔어요.',
  },
  {
    id: 3,
    part: 1,
    title: '첨삭·퇴고',
    short: '퇴고',
    what: '고칠 일을 하나씩 고쳐요. 쪽마다 편집자 첨삭을 받고, 소리 내어 읽어 봐요. 한 줄 소개도 정해요.',
    doneWhen: '소리 내어 읽어도 매끄럽고, 한 줄 소개와 대상 나이가 정해졌어요.',
  },
  {
    id: 4,
    part: 2,
    title: '쪽 나누기',
    short: '쪽 나누기',
    what: '긴 글을 그림책 장면(쪽)으로 나눠요. 넘길 때 궁금해지는 곳에 표시해요.',
    doneWhen: '장면마다 글이 나뉘고, 넘기는 순간이 표시됐어요.',
  },
  {
    id: 5,
    part: 2,
    title: '구도 회의',
    short: '구도',
    what: '아트디렉터와 쪽마다 그림 구도를 정해요: 가까이/멀리, 글 자리, 그림만 보여 줄 이야기.',
    doneWhen: '모든 쪽의 구도가 정해졌어요.',
  },
  {
    id: 6,
    part: 2,
    title: '러프 더미북',
    short: '더미북',
    what: '연필 스케치 같은 러프 그림을 넣어 그림책 모양 시안(더미북)을 만들고, 다시 합평을 받아요.',
    doneWhen: '러프 그림이 들어간 더미북 PDF가 있고, 두 번째 합평을 받았어요.',
  },
  {
    id: 7,
    part: 2,
    title: '완성 그림·투고',
    short: '투고',
    what: '완성 그림 2~3장, 표지와 제목을 정하고 판매 점검을 받아요. 투고 꾸러미를 챙겨요.',
    doneWhen: '완성 그림·표지·판매 점검·AI 규정 확인을 마치고 투고 꾸러미를 보낼 수 있어요.',
  },
];

export const EXPERT_INFO = {
  editor: { name: '아동문학 편집자', focus: '이야기·문장·아이 눈높이' },
  artDirector: { name: '그림책 아트디렉터', focus: '그림책다움·장면·넘김' },
  planner: { name: '출판 기획자', focus: '팔릴 만한가·비슷한 책·독자' },
} as const;

/** 그림책은 보통 32쪽, 장면(펼침면)으로는 12~14개 */
export const RECOMMENDED_SCENES = { min: 12, max: 14 };

const STEP_IDS: JourneyStepId[] = [1, 2, 3, 4, 5, 6, 7];

function isStepId(v: unknown): v is JourneyStepId {
  return typeof v === 'number' && (STEP_IDS as number[]).includes(v);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strList(v: unknown, max = 12): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, max) : [];
}

function obj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function normalizeReview(raw: unknown): ExpertReview | null {
  const r = obj(raw);
  if (!r) return null;
  const opinions = (Array.isArray(r.opinions) ? r.opinions : [])
    .map(obj)
    .filter((o): o is Record<string, unknown> => o !== null)
    .filter((o) => o.role === 'editor' || o.role === 'artDirector' || o.role === 'planner')
    .map((o) => ({
      role: o.role as ExpertReview['opinions'][number]['role'],
      score: typeof o.score === 'number' && Number.isFinite(o.score) ? Math.min(5, Math.max(1, Math.round(o.score))) : 3,
      verdict: str(o.verdict),
      overview: str(o.overview),
      strengths: strList(o.strengths),
      points: (Array.isArray(o.points) ? o.points : [])
        .map(obj)
        .filter((pt): pt is Record<string, unknown> => pt !== null)
        .map(
          (pt): ExpertPoint => ({
            quote: str(pt.quote),
            problem: str(pt.problem),
            why: str(pt.why),
            suggestion: str(pt.suggestion),
            example: str(pt.example),
          })
        )
        .filter((pt) => pt.problem.trim() !== '')
        .slice(0, 8),
    }));
  const todo = (Array.isArray(r.todo) ? r.todo : [])
    .map(obj)
    .filter((t): t is Record<string, unknown> => t !== null && str(t.text).trim() !== '')
    .map((t, i) => ({ id: str(t.id) || `todo-${i}`, text: str(t.text), done: t.done === true }));
  return {
    id: str(r.id) || `review-${Date.now()}`,
    createdAt: str(r.createdAt) || new Date().toISOString(),
    round: r.round === 'dummy' ? 'dummy' : 'manuscript',
    opinions,
    agreed: str(r.agreed),
    todo,
    generatedBy: r.generatedBy === 'gemini' || r.generatedBy === 'openai' ? r.generatedBy : 'demo',
  };
}

const EDIT_CATEGORIES: LineEditItem['category'][] = [
  '맞춤법',
  '띄어쓰기',
  '문장 길이',
  '반복',
  '아이 눈높이',
  '표현',
  '시점·시제',
  '기타',
];

export function asEditCategory(v: unknown): LineEditItem['category'] {
  return EDIT_CATEGORIES.includes(v as LineEditItem['category']) ? (v as LineEditItem['category']) : '기타';
}

function normalizeLineEditSet(raw: unknown): LineEditSet | null {
  const r = obj(raw);
  if (!r) return null;
  const items = (Array.isArray(r.items) ? r.items : [])
    .map(obj)
    .filter((it): it is Record<string, unknown> => it !== null && str(it.original) !== '')
    .map(
      (it, i): LineEditItem => ({
        id: str(it.id) || `edit-${i}`,
        pageId: str(it.pageId),
        pageNumber: typeof it.pageNumber === 'number' ? it.pageNumber : 0,
        original: str(it.original),
        revised: str(it.revised),
        reason: str(it.reason),
        category: asEditCategory(it.category),
        status: it.status === 'applied' || it.status === 'skipped' ? it.status : 'open',
      })
    );
  return {
    id: str(r.id) || `edits-${Date.now()}`,
    createdAt: str(r.createdAt) || new Date().toISOString(),
    summary: str(r.summary),
    items,
    generatedBy: r.generatedBy === 'gemini' || r.generatedBy === 'openai' ? r.generatedBy : 'demo',
  };
}

function normalizeMarket(raw: unknown): MarketCheck | null {
  const m = obj(raw);
  if (!m) return null;
  return {
    id: str(m.id) || `market-${Date.now()}`,
    createdAt: str(m.createdAt) || new Date().toISOString(),
    stage: m.stage === 'final' ? 'final' : 'manuscript',
    targetReader: str(m.targetReader),
    oneLiner: str(m.oneLiner),
    difference: str(m.difference),
    titleIdeas: strList(m.titleIdeas, 6),
    coverIdea: str(m.coverIdea),
    risks: strList(m.risks, 6),
    generatedBy: m.generatedBy === 'gemini' || m.generatedBy === 'openai' ? m.generatedBy : 'demo',
  };
}

export function emptyJourney(): BookJourney {
  return {
    current: 1,
    done: [],
    savedAt: {},
    reviews: [],
    lineEdits: [],
    marketChecks: [],
    oneLiner: '',
    aiRuleChecked: false,
    finalPageIds: [],
  };
}

/** 저장된 기록이 망가져 있어도 화면이 멈추지 않게 정리한다 */
export function normalizeJourney(raw: unknown): BookJourney {
  const j = obj(raw);
  if (!j) return emptyJourney();
  const savedAt: Record<string, string> = {};
  const rawSaved = obj(j.savedAt);
  if (rawSaved) {
    for (const [k, v] of Object.entries(rawSaved)) if (typeof v === 'string') savedAt[k] = v;
  }
  return {
    current: isStepId(j.current) ? j.current : 1,
    done: (Array.isArray(j.done) ? j.done : []).filter(isStepId),
    savedAt,
    reviews: (Array.isArray(j.reviews) ? j.reviews : [])
      .map(normalizeReview)
      .filter((r): r is ExpertReview => r !== null)
      .slice(0, 10),
    lineEdits: (Array.isArray(j.lineEdits) ? j.lineEdits : [])
      .map(normalizeLineEditSet)
      .filter((e): e is LineEditSet => e !== null)
      .slice(0, 3),
    marketChecks: (Array.isArray(j.marketChecks) ? j.marketChecks : [])
      .map(normalizeMarket)
      .filter((m): m is MarketCheck => m !== null)
      .slice(0, 6),
    oneLiner: str(j.oneLiner),
    aiRuleChecked: j.aiRuleChecked === true,
    finalPageIds: strList(j.finalPageIds, 40),
  };
}

export function normalizeComposition(raw: unknown): PageComposition {
  const c = obj(raw) ?? {};
  const shots = ['close', 'medium', 'wide'];
  const places = ['top', 'bottom', 'left', 'right', 'apart'];
  return {
    shot: shots.includes(str(c.shot)) ? (c.shot as PageComposition['shot']) : '',
    textPlace: places.includes(str(c.textPlace)) ? (c.textPlace as PageComposition['textPlace']) : '',
    pageTurn: c.pageTurn === true,
    imageStory: str(c.imageStory),
  };
}

export const SHOT_LABELS: Record<PageComposition['shot'], string> = {
  '': '정하지 않음',
  close: '가까이 (얼굴·손)',
  medium: '중간 (인물과 주변)',
  wide: '멀리 (배경 전체)',
};

export const TEXT_PLACE_LABELS: Record<PageComposition['textPlace'], string> = {
  '': '정하지 않음',
  top: '위쪽 하늘·여백',
  bottom: '아래쪽',
  left: '왼쪽 쪽',
  right: '오른쪽 쪽',
  apart: '그림과 따로 (흰 바탕)',
};

/** 구도를 그림 AI 명령에 쓸 짧은 영어로 */
export function compositionPrompt(c: PageComposition | undefined): string {
  if (!c) return '';
  const parts: string[] = [];
  if (c.shot === 'close') parts.push('close-up shot');
  if (c.shot === 'medium') parts.push('medium shot');
  if (c.shot === 'wide') parts.push('wide establishing shot');
  if (c.textPlace === 'top') parts.push('leave empty space at the top for text');
  if (c.textPlace === 'bottom') parts.push('leave empty space at the bottom for text');
  if (c.textPlace === 'left') parts.push('leave empty space on the left for text');
  if (c.textPlace === 'right') parts.push('leave empty space on the right for text');
  return parts.join(', ');
}

// --- 글 세기 ---

export function bookCharCount(book: StoryBook): number {
  return book.pages.reduce((sum, p) => sum + p.text.replace(/\s/g, '').length, 0);
}

export function filledPageCount(book: StoryBook): number {
  return book.pages.filter((p) => p.text.trim()).length;
}

// --- 단계 저장 ---

function versionText(pages: { text: string }[]): string {
  return pages.map((p) => p.text.trim()).join('\n');
}

/**
 * 단계를 저장한다: 저장 시각을 남기고, 글이 마지막 판본과 다르면 '○단계 저장' 판본을 하나 더 남긴다.
 * (판본은 글만, 최대 20개 — 오래된 것부터 빠진다)
 */
export function withStepSaved(book: StoryBook, step: JourneyStepId, label?: string): StoryBook {
  const journey = normalizeJourney(book.journey);
  const info = JOURNEY_STEPS.find((s) => s.id === step)!;
  const versions = book.versions ?? [];
  const latest = versions[0];
  const text = versionText(book.pages);
  let nextVersions = versions;
  if (text.trim() && (!latest || versionText(latest.pages) !== text || latest.title !== book.title)) {
    const ver: BookVersion = {
      id: `ver-step${step}-${Date.now().toString(36)}`,
      savedAt: new Date().toISOString(),
      label: label ?? `${step}단계 ${info.title} 저장`,
      title: book.title,
      pages: book.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    };
    nextVersions = [ver, ...versions].slice(0, 20);
  }
  return {
    ...book,
    versions: nextVersions,
    journey: { ...journey, savedAt: { ...journey.savedAt, [String(step)]: new Date().toISOString() } },
  };
}

/** 이 단계를 마치고 다음 단계로 (저장 포함) */
export function withStepDone(book: StoryBook, step: JourneyStepId): StoryBook {
  const info = JOURNEY_STEPS.find((s) => s.id === step)!;
  const saved = withStepSaved(book, step, `${step}단계 ${info.title} 마침`);
  const journey = normalizeJourney(saved.journey);
  const done = journey.done.includes(step) ? journey.done : [...journey.done, step].sort();
  const next = (step < 7 ? step + 1 : 7) as JourneyStepId;
  return { ...saved, journey: { ...journey, done, current: next } };
}

export function withJourney(book: StoryBook, patch: Partial<BookJourney>): StoryBook {
  return { ...book, journey: { ...normalizeJourney(book.journey), ...patch } };
}

export function formatSavedAt(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `오늘 ${hm}`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${hm}`;
}
