/**
 * 그림책 완성 길잡이의 AI 전문가
 * - 전문가 합평: 아동문학 편집자 · 그림책 아트디렉터 · 출판 기획자 (원고 합평 / 더미북 합평)
 * - 구도 회의: 아트디렉터가 쪽마다 구도·글 자리·넘김·그림이 할 이야기를 제안
 * - 판매 점검: 출판 기획자가 독자·한 줄 소개·비슷한 책과 다른 점·제목·표지를 봄
 *
 * 체험판(demo)에서는 원고를 세어 본 어림 결과를 준다 (AI 호출 없음).
 * AI는 평과 방향만 말하고, 원고를 대신 써 주지 않는다.
 */
import type {
  AuthorSettings,
  ExpertOpinion,
  ExpertPoint,
  ExpertReview,
  ExpertRole,
  LineEditItem,
  LineEditSet,
  MarketCheck,
  PageComposition,
  StoryBook,
} from '../types';
import { ageGuidelineFor, askAiForJson } from './aiService';
import { asEditCategory, EXPERT_INFO, normalizeComposition, RECOMMENDED_SCENES, SHOT_LABELS, TEXT_PLACE_LABELS } from './journey';

const ROLES: ExpertRole[] = ['editor', 'artDirector', 'planner'];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

function strList(v: unknown, max: number): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()).slice(0, max)
    : [];
}

function score(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(5, Math.max(1, Math.round(v))) : 3;
}

function manuscriptText(book: StoryBook, withComposition = false): string {
  return book.pages
    .filter((p) => p.text.trim())
    .map((p) => {
      let line = `[${p.pageNumber}쪽] ${p.text.trim()}`;
      if (withComposition) {
        const c = normalizeComposition(p.composition);
        const notes = [
          c.shot ? `구도 ${SHOT_LABELS[c.shot]}` : '',
          c.textPlace ? `글 자리 ${TEXT_PLACE_LABELS[c.textPlace]}` : '',
          c.pageTurn ? '넘김 순간' : '',
          c.imageStory ? `그림이 할 이야기: ${c.imageStory}` : '',
          p.imageUrl ? (p.imageKind === 'final' ? '완성 그림 있음' : '러프 그림 있음') : '그림 없음',
        ].filter(Boolean);
        line += `\n   (${notes.join(' / ')})`;
      }
      return line;
    })
    .join('\n')
    .slice(0, 14000);
}

function requireText(book: StoryBook): void {
  if (!book.pages.some((p) => p.text.trim())) {
    throw new Error('아직 원고가 비어 있어요. 먼저 글을 써 주세요.');
  }
}

// ---------- 전문가 합평 ----------

const EXPERT_PERSONAS = `- editor (아동문학 편집자 15년차, 신춘문예 예심 경험): 이야기 구조(시작-사건-위기-해결), 주인공의 욕망과 결핍·스스로 해결하는지, 문장(길이·리듬·반복·맞춤법), 아이 눈높이, 교훈을 말로 하지 않는지 봅니다.
- artDirector (그림책 아트디렉터, 그림 작가 출신): 그림책다운 글인지(그림이 보여 줄 여지를 남기는지, 글이 그림을 설명하느라 길어지지 않는지), 장면 수(보통 12~14장면, 32쪽)와 장면 전환, 넘기는 순간의 궁금증, 장면마다 무엇이 '보이는지' 봅니다.
- planner (출판 기획자, 판매·마케팅): 대상 독자와 읽어 주는 어른, 비슷한 주제의 책들과 무엇이 다른지, 한 줄로 소개되는지, 제목, 서점·도서관에서 고를 이유를 봅니다.`;

export async function runExpertPanel(params: {
  book: StoryBook;
  settings: AuthorSettings;
  round: 'manuscript' | 'dummy';
}): Promise<ExpertReview> {
  const { book, settings, round } = params;
  requireText(book);
  if (settings.provider === 'demo') return demoPanel(book, round);

  const age = ageGuidelineFor(book.ageGroup);
  const prompt = `세 전문가가 한 원고를 각자 꼼꼼히 읽고 합평합니다. 작가는 등단을 준비하는 초보 동화 작가이고, 구체적이고 자세한 평을 원합니다.
막연한 칭찬이나 일반론("묘사를 더 생생하게")은 쓰지 말고, 반드시 원고의 실제 구절을 인용해 근거를 대세요.
말투는 솔직하되 작가를 존중하는 해요체, 쉬운 말.

[합평 종류] ${round === 'dummy' ? '더미북 합평 — 쪽 나누기·구도·러프 그림이 들어간 시안입니다. 장면 흐름, 넘김, 글과 그림의 나눔, 쪽마다 글의 양을 중심으로 보세요.' : '원고 합평 — 글 원고 전체를 봅니다.'}
[작품] 제목: ${book.title} / 대상: ${age.label} (${age.guide}) / 지금 ${book.pages.length}쪽, ${book.pages.reduce((n, p) => n + p.text.replace(/\s/g, '').length, 0)}자

[세 전문가]
${EXPERT_PERSONAS}

[원고]
${manuscriptText(book, round === 'dummy')}

[쓰는 법 — 전문가마다]
- score: 5 = 그대로 투고, 4 = 작은 손질, 3 = 손볼 곳 있음(평범한 습작의 기준), 2 = 구조 손질, 1 = 다시 쓰기 권함. 후하게 주지 마세요.
- verdict: 한 줄 평.
- overview: 이 전문가 눈으로 본 자세한 총평 4~6문장. 작품의 핵심 매력, 가장 큰 약점, 그 둘의 관계를 말하세요.
- strengths: 좋은 점 2~3개. 각각 원문을 「」로 짧게 인용하고 왜 좋은지.
- points: 고칠 점 4~6개, 중요한 것부터. 각 항목:
  quote: 원고에서 그대로 옮긴 구절(없으면 "작품 전체"),
  problem: 무엇이 문제인지 한 문장,
  why: 왜 문제인지(독자 아이·심사위원·편집자 입장에서) 1~2문장,
  suggestion: 어떻게 고칠지 구체적인 방향 1~2문장,
  example: 고쳐 쓴 예시 한두 문장(작가의 문체를 살려서, "예:"로 시작하지 말 것).
- 세 전문가가 같은 말을 반복하지 않게, 각자 맡은 눈으로만 보세요.
- agreed: 세 사람이 공통으로 짚은 것 2문장.
- todo: 작가가 다음에 할 일 5~8개. "~하기" 꼴, 중요한 것부터, 어느 쪽인지 밝히기. 누가 짚었는지는 적지 마세요.

[반환 JSON]
{
  "opinions": [
    { "role": "editor", "score": 3, "verdict": "...", "overview": "...", "strengths": ["..."],
      "points": [ { "quote": "...", "problem": "...", "why": "...", "suggestion": "...", "example": "..." } ] },
    { "role": "artDirector", ... },
    { "role": "planner", ... }
  ],
  "agreed": "...",
  "todo": ["..."]
}`;
  const parsed = obj(
    await askAiForJson({ system: '당신은 그림책 출판사의 합평회를 진행합니다. 세 전문가의 목소리를 각각 충실히 옮깁니다.', prompt, settings })
  );
  const rawOps = Array.isArray(parsed.opinions) ? parsed.opinions.map(obj) : [];
  const opinions: ExpertOpinion[] = ROLES.map((role) => {
    const found = rawOps.find((o) => o.role === role) ?? {};
    const points: ExpertPoint[] = (Array.isArray(found.points) ? found.points : [])
      .map(obj)
      .map((pt) => ({
        quote: str(pt.quote),
        problem: str(pt.problem),
        why: str(pt.why),
        suggestion: str(pt.suggestion),
        example: str(pt.example),
      }))
      .filter((pt) => pt.problem)
      .slice(0, 8);
    return {
      role,
      score: score(found.score),
      verdict: str(found.verdict, `${EXPERT_INFO[role].name}의 평을 받지 못했어요. 다시 받아 보세요.`),
      overview: str(found.overview),
      strengths: strList(found.strengths, 4),
      points,
    };
  });
  // AI가 끝에 영어 역할 이름을 붙이면 한국어로 바꾼다: "(editor)" → "(아동문학 편집자)"
  const roleName = (t: string) =>
    t.replace(/\s*\((editor|artDirector|planner)\)/g, (_m, r: ExpertRole) => ` (${EXPERT_INFO[r].name})`);
  const todo = strList(parsed.todo, 10).map((text, i) => ({ id: `todo-${Date.now().toString(36)}-${i}`, text: roleName(text), done: false }));
  return {
    id: makeId('review'),
    createdAt: new Date().toISOString(),
    round,
    opinions,
    agreed: str(parsed.agreed),
    todo,
    generatedBy: settings.provider,
  };
}

function longestSentences(text: string, count: number): string[] {
  return text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .slice(0, count);
}

function demoPanel(book: StoryBook, round: 'manuscript' | 'dummy'): ExpertReview {
  const pages = book.pages.filter((p) => p.text.trim());
  const text = pages.map((p) => p.text).join(' ');
  const chars = text.replace(/\s/g, '').length;
  const sentences = text.split(/[.!?…]+/).filter((s) => s.trim());
  const avg = sentences.length ? Math.round(chars / sentences.length) : 0;
  const hasDialogue = /["“”'‘’]/.test(text);
  const moral = text.match(/[^.!?…]*(해야\s?해|하면\s?안|교훈|깨달았|알게\s?되었)[^.!?…]*[.!?…]?/);
  const sceneCount = book.pages.length;
  const first = pages[0]?.text.trim().split(/(?<=[.!?…])\s/)[0] ?? '';
  const longOnes = longestSentences(text, 2);
  const note = '(체험판 어림 평 — AI를 연결하면 원고를 직접 읽고 자세히 평해요)';
  const editorPoints: ExpertPoint[] = [
    ...longOnes
      .filter((s) => s.length > 40)
      .map((s) => ({
        quote: s.slice(0, 60),
        problem: `한 문장이 ${s.length}자로 길어요.`,
        why: '소리 내어 읽어 줄 때 숨이 차고, 아이가 누가 무엇을 했는지 놓치기 쉬워요.',
        suggestion: '주어와 동작이 바뀌는 곳에서 문장을 끊어 두세 문장으로 나눠 보세요.',
        example: '',
      })),
    ...(moral
      ? [
          {
            quote: moral[0].trim().slice(0, 60),
            problem: '교훈을 문장으로 직접 말하고 있어요.',
            why: '심사위원과 편집자가 가장 먼저 짚는 습작의 버릇이에요. 아이는 설명보다 행동에서 배워요.',
            suggestion: '주인공이 달라진 행동 하나로 보여 주고, 교훈 문장은 빼 보세요.',
            example: '',
          },
        ]
      : []),
    ...(!hasDialogue
      ? [
          {
            quote: '작품 전체',
            problem: '주인공의 목소리(대화)가 거의 없어요.',
            why: '대화가 있으면 인물의 성격이 바로 보이고, 읽어 주는 어른도 목소리를 바꿔 읽을 수 있어요.',
            suggestion: '중요한 장면 두 곳에서 주인공이 한마디씩 하게 해 보세요.',
            example: '',
          },
        ]
      : []),
  ];
  const adPoints: ExpertPoint[] =
    round === 'dummy'
      ? [
          {
            quote: '쪽 흐름',
            problem: '넘김 순간이 충분한지 확인이 필요해요.',
            why: '그림책은 쪽을 넘길 때 다음이 궁금해야 끝까지 읽혀요.',
            suggestion: '전체 쪽의 1/4쯤에 "넘김 순간" 표시를 두고, 그 쪽 마지막 문장을 질문이나 멈춤으로 끝내 보세요.',
            example: '',
          },
        ]
      : [
          {
            quote: '작품 전체',
            problem:
              sceneCount < RECOMMENDED_SCENES.min
                ? `지금 ${sceneCount}쪽이라 장면 나눔이 아직 안 보여요.`
                : '장면마다 그림이 보여 줄 것이 있는지 확인이 필요해요.',
            why: `그림책은 보통 ${RECOMMENDED_SCENES.min}~${RECOMMENDED_SCENES.max}장면이에요. 장면이 바뀌는 곳이 분명해야 그림 작가가 그릴 수 있어요.`,
            suggestion: '장소·시간이 바뀌는 곳에 빈 줄을 넣어 두세요. 4단계 쪽 나누기에서 그대로 쓸 수 있어요.',
            example: '',
          },
        ];
  const opinions: ExpertOpinion[] = [
    {
      role: 'editor',
      score: avg > 40 || moral ? 3 : 4,
      verdict: '이야기 뼈대는 보여요. 문장 길이와 교훈 말하기를 먼저 살펴요.',
      overview: `${note} 원고는 ${chars}자, 문장 평균 ${avg}자예요. 첫 문장은 「${first.slice(0, 30)}」로 시작해요.`,
      strengths: [chars > 300 ? `원고가 ${chars}자로 처음부터 끝까지 이어져 있어요.` : '짧고 부담 없이 읽혀요.'],
      points: editorPoints,
    },
    {
      role: 'artDirector',
      score: 3,
      verdict: '그림이 보여 줄 여지를 남기는지가 관건이에요.',
      overview: `${note} 색·모양·몸짓처럼 그림으로 보여 줄 수 있는 묘사는 글에서 줄여도 돼요.`,
      strengths: ['장면으로 나눌 수 있는 사건이 있어요.'],
      points: adPoints,
    },
    {
      role: 'planner',
      score: 3,
      verdict: '누구에게 왜 권할 책인지 한 줄로 정리해 두세요.',
      overview: `${note} 대상 나이는 정해져 있어요. 비슷한 주제의 그림책과 다른 점 하나를 앞세우면 좋아요.`,
      strengths: ['대상 나이가 정해져 있어요.'],
      points: [
        {
          quote: '작품 전체',
          problem: '한 줄 소개가 아직 없어요.',
          why: '투고할 때 편집자가 가장 먼저 읽는 것이 한 줄 소개와 기획 의도예요.',
          suggestion: '"○○가 ○○하려다 ○○하게 되는 이야기" 꼴로 적어 보세요.',
          example: '',
        },
      ],
    },
  ];
  const todo = opinions
    .flatMap((o) => o.points.map((p) => p.suggestion))
    .slice(0, 5)
    .map((t, i) => ({ id: `todo-${Date.now().toString(36)}-${i}`, text: t, done: false }));
  return {
    id: makeId('review'),
    createdAt: new Date().toISOString(),
    round,
    opinions,
    agreed: '체험판은 글자를 세어 본 어림 평이에요. AI를 연결하면 세 전문가가 원고를 직접 읽고 자세히 평해요.',
    todo,
    generatedBy: 'demo',
  };
}

// ---------- 문장 첨삭 (빨간펜) ----------

const CHUNK_CHARS = 3000;

/** 원고를 AI에 나눠 보낼 묶음으로 (쪽 경계 유지, 아주 긴 쪽은 문단으로 나눔) */
function editChunks(book: StoryBook): { pageId: string; pageNumber: number; text: string }[][] {
  const pieces: { pageId: string; pageNumber: number; text: string }[] = [];
  for (const p of book.pages) {
    if (!p.text.trim()) continue;
    if (p.text.length <= CHUNK_CHARS) {
      pieces.push({ pageId: p.id, pageNumber: p.pageNumber, text: p.text });
      continue;
    }
    let buf = '';
    for (const para of p.text.split(/\n+/)) {
      if (buf && buf.length + para.length > CHUNK_CHARS) {
        pieces.push({ pageId: p.id, pageNumber: p.pageNumber, text: buf });
        buf = '';
      }
      buf += (buf ? '\n' : '') + para;
    }
    if (buf.trim()) pieces.push({ pageId: p.id, pageNumber: p.pageNumber, text: buf });
  }
  const chunks: { pageId: string; pageNumber: number; text: string }[][] = [];
  let cur: typeof pieces = [];
  let size = 0;
  for (const piece of pieces) {
    if (cur.length && size + piece.text.length > CHUNK_CHARS) {
      chunks.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(piece);
    size += piece.text.length;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

export async function lineEditManuscript(params: {
  book: StoryBook;
  settings: AuthorSettings;
  onProgress?: (done: number, total: number) => void;
}): Promise<LineEditSet> {
  const { book, settings, onProgress } = params;
  requireText(book);
  if (settings.provider === 'demo') return demoLineEdit(book);

  const age = ageGuidelineFor(book.ageGroup);
  const chunks = editChunks(book);
  const items: LineEditItem[] = [];
  const summaries: string[] = [];
  for (let c = 0; c < chunks.length; c += 1) {
    onProgress?.(c, chunks.length);
    const chunk = chunks[c];
    const textBlock = chunk.map((p) => `[${p.pageNumber}쪽]\n${p.text}`).join('\n\n');
    const prompt = `당신은 그림책 출판사의 아동문학 교정·교열 편집자입니다. 등단을 준비하는 작가의 원고를 빨간펜으로 한 문장씩 꼼꼼히 첨삭합니다.
대상 독자: ${age.label} (${age.guide})

[첨삭 기준]
- 맞춤법·띄어쓰기(국립국어원 표준), 문장 길이(소리 내어 읽기 좋은지), 같은 낱말·어미의 반복, 아이 눈높이에 맞지 않는 낱말, 더 생생하거나 정확한 표현, 시점·시제가 흔들리는 곳.
- 작가의 문체와 이야기 내용은 바꾸지 마세요. 고칠 필요가 있는 곳만, 그러나 빠짐없이 찾아 주세요(이 부분에서 5~20곳).
- 작가가 일부러 쓴 리듬·반복·흉내말(예: "한 칸, 또 한 칸.")은 분명한 문제가 있을 때만 고치세요.
- 한 항목에서는 한 가지만 고치세요. 맞춤법·띄어쓰기 항목은 그것만 바로잡고 표현을 덧붙이지 마세요. 표현까지 바꾸고 싶으면 따로 "표현" 항목으로 적으세요.
- original 은 원고에 있는 그대로 복사한 연속된 구절(한 문장 이하). 글자 하나도 바꾸지 마세요. 찾을 수 없는 구절은 쓰지 마세요.
- revised 는 그 구절을 고친 것. 문장을 나눌 때는 두 문장 모두 적으세요.
- reason 은 왜 고쳤는지 1~2문장, 쉬운 말.
- category 는 "맞춤법","띄어쓰기","문장 길이","반복","아이 눈높이","표현","시점·시제","기타" 중 하나.

[원고]
${textBlock}

[반환 JSON]
{ "summary": "이 부분 문장에 대한 총평 2문장",
  "items": [ { "page": 1, "original": "...", "revised": "...", "reason": "...", "category": "띄어쓰기" } ] }`;
    const parsed = obj(
      await askAiForJson({ system: '당신은 꼼꼼한 아동문학 교정·교열 편집자입니다.', prompt, settings })
    );
    const s = str(parsed.summary);
    if (s) summaries.push(s);
    for (const raw of Array.isArray(parsed.items) ? parsed.items.map(obj) : []) {
      const original = typeof raw.original === 'string' ? raw.original.trim() : '';
      const revised = str(raw.revised);
      if (!original || !revised || original === revised) continue;
      const pageNumber = Number(raw.page);
      // 지어낸 구절은 버린다: 그 쪽(없으면 이 묶음 어디든) 글에 그대로 있어야 한다
      const owner =
        chunk.find((p) => p.pageNumber === pageNumber && p.text.includes(original)) ??
        chunk.find((p) => p.text.includes(original));
      if (!owner) continue;
      if (items.some((it) => it.pageId === owner.pageId && it.original === original)) continue;
      items.push({
        id: `edit-${Date.now().toString(36)}-${items.length}`,
        pageId: owner.pageId,
        pageNumber: owner.pageNumber,
        original,
        revised,
        reason: str(raw.reason),
        category: asEditCategory(raw.category),
        status: 'open',
      });
    }
  }
  onProgress?.(chunks.length, chunks.length);
  if (items.length === 0 && summaries.length === 0) {
    throw new Error('첨삭 결과를 받지 못했어요. 잠시 뒤 다시 해 주세요.');
  }
  return {
    id: makeId('edits'),
    createdAt: new Date().toISOString(),
    summary: summaries.join(' '),
    items,
    generatedBy: settings.provider,
  };
}

/** 체험판: 자주 틀리는 띄어쓰기·긴 문장·반복만 찾아 준다 */
const COMMON_SPACING: [RegExp, string, string][] = [
  [/([가-힣])있는/g, '$1 있는', '"~어 있다"의 "있다"는 띄어 써요.'],
  [/([가-힣])있었/g, '$1 있었', '"~어 있다"의 "있다"는 띄어 써요.'],
  [/할수/g, '할 수', '"수"는 띄어 써요.'],
  [/될수/g, '될 수', '"수"는 띄어 써요.'],
  [/것같/g, '것 같', '"같다"는 띄어 써요.'],
  [/안되/g, '안 되', '"안"은 띄어 써요.'],
];

function demoLineEdit(book: StoryBook): LineEditSet {
  const items: LineEditItem[] = [];
  const push = (pageId: string, pageNumber: number, original: string, revised: string, reason: string, category: LineEditItem['category']) => {
    if (items.some((it) => it.pageId === pageId && it.original === original)) return;
    items.push({ id: `edit-${Date.now().toString(36)}-${items.length}`, pageId, pageNumber, original, revised, reason, category, status: 'open' });
  };
  for (const page of book.pages) {
    const text = page.text;
    for (const [re, rep, reason] of COMMON_SPACING) {
      for (const m of text.matchAll(new RegExp(re.source, 'g'))) {
        const start = Math.max(0, (m.index ?? 0) - 6);
        const original = text.slice(start, (m.index ?? 0) + m[0].length + 4);
        push(page.id, page.pageNumber, original, original.replace(new RegExp(re.source), rep), reason, '띄어쓰기');
      }
    }
    for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
      const s = sentence.trim();
      if (s.length > 45) {
        push(page.id, page.pageNumber, s, s, `한 문장이 ${s.length}자예요. 주어나 동작이 바뀌는 곳에서 끊어 보세요. (체험판은 고친 문장을 만들지 못해요)`, '문장 길이');
      }
    }
  }
  return {
    id: makeId('edits'),
    createdAt: new Date().toISOString(),
    summary: '체험판 첨삭은 자주 틀리는 띄어쓰기와 긴 문장만 찾아요. AI를 연결하면 편집자가 한 문장씩 고친 문장과 이유를 달아 줘요.',
    items: items.slice(0, 30),
    generatedBy: 'demo',
  };
}

// ---------- 구도 회의 ----------

export async function planComposition(params: {
  book: StoryBook;
  settings: AuthorSettings;
}): Promise<Record<string, { composition: PageComposition; sceneDescription: string }>> {
  const { book, settings } = params;
  requireText(book);
  if (settings.provider === 'demo') return demoComposition(book);

  const age = ageGuidelineFor(book.ageGroup);
  const prompt = `당신은 그림책 아트디렉터(그림 작가 출신)입니다. 아래 원고의 쪽마다 그림 구도를 제안해 주세요.
그림책에서는 쪽마다 가까이·멀리를 섞어 리듬을 만들고, 넘기는 순간에 궁금증을 두며, 그림이 글에 없는 것을 보여 줄 때 좋아요.

[작품] ${book.title} / 대상: ${age.label}

[원고]
${manuscriptText(book)}

[반환 JSON] 쪽마다 하나씩, 모든 쪽:
{ "pages": [ {
  "page": 1,
  "shot": "close" | "medium" | "wide",
  "textPlace": "top" | "bottom" | "left" | "right" | "apart",
  "pageTurn": true 또는 false (이 쪽을 넘길 때 궁금해지면 true, 전체의 1/4 정도만),
  "imageStory": "그림만 보여 줄 이야기 한 문장 (글에 없는 표정·소품·배경의 작은 사건)",
  "scene": "그림 장면 메모 한 문장 (누가 어디서 무엇을 하는지, 한국어)"
} ] }`;
  const parsed = obj(
    await askAiForJson({ system: '당신은 그림책 아트디렉터입니다.', prompt, settings })
  );
  const rawPages = Array.isArray(parsed.pages) ? parsed.pages.map(obj) : [];
  const out: Record<string, { composition: PageComposition; sceneDescription: string }> = {};
  for (const page of book.pages) {
    const found = rawPages.find((r) => Number(r.page) === page.pageNumber);
    if (!found) continue;
    out[page.id] = {
      composition: normalizeComposition({
        shot: found.shot,
        textPlace: found.textPlace,
        pageTurn: found.pageTurn === true,
        imageStory: str(found.imageStory),
      }),
      sceneDescription: str(found.scene),
    };
  }
  if (Object.keys(out).length === 0) throw new Error('구도 의견을 받지 못했어요. 다시 해 주세요.');
  return out;
}

function demoComposition(book: StoryBook): Record<string, { composition: PageComposition; sceneDescription: string }> {
  const out: Record<string, { composition: PageComposition; sceneDescription: string }> = {};
  const n = book.pages.length;
  book.pages.forEach((page, i) => {
    const isEdge = i === 0 || i === n - 1;
    const shot: PageComposition['shot'] = isEdge ? 'wide' : i % 3 === 1 ? 'close' : 'medium';
    const turn = /[?？…!]\s*["”’]?\s*$/.test(page.text.trim()) || (n > 3 && i === Math.floor(n * 0.7));
    out[page.id] = {
      composition: {
        shot,
        textPlace: shot === 'wide' ? 'top' : i % 2 === 0 ? 'left' : 'right',
        pageTurn: turn && i < n - 1,
        imageStory: '',
      },
      sceneDescription: page.text.trim().split(/[.!?…]/)[0]?.slice(0, 40) ?? '',
    };
  });
  return out;
}

// ---------- 판매 점검 ----------

export async function checkMarket(params: {
  book: StoryBook;
  settings: AuthorSettings;
  stage: 'manuscript' | 'final';
  oneLiner: string;
}): Promise<MarketCheck> {
  const { book, settings, stage, oneLiner } = params;
  requireText(book);
  if (settings.provider === 'demo') return demoMarket(book, stage, oneLiner);

  const age = ageGuidelineFor(book.ageGroup);
  const prompt = `당신은 한국 그림책 출판 기획자(판매·마케팅)입니다. 아래 원고가 독자에게 고를 이유가 있는 책인지 점검해 주세요.
${stage === 'final' ? '지금은 투고 직전입니다. 제목 후보와 표지 아이디어도 주세요.' : '지금은 글 원고가 끝난 때입니다. 독자와 한 줄 소개, 다른 책과 다른 점을 중심으로.'}
특정 실제 책 제목을 지어내지 말고, "비슷한 주제의 그림책들은 보통 ~" 처럼 경향으로 말하세요. 해요체, 쉬운 말.

[작품] 제목: ${book.title} / 대상: ${age.label} / 작가가 쓴 한 줄 소개: ${oneLiner || '(아직 없음)'}

[원고]
${manuscriptText(book)}

[반환 JSON]
{
  "targetReader": "누가 어떤 때 이 책을 고를지 1~2문장",
  "oneLiner": "다듬은 한 줄 소개",
  "difference": "비슷한 책들과 다른 점(또는 아직 약한 점) 1~2문장",
  "titleIdeas": ["제목 후보", ...3개],
  "coverIdea": "표지 그림 아이디어 한 문장",
  "risks": ["팔기 어려울 수 있는 점", ...1~3개]
}`;
  const p = obj(await askAiForJson({ system: '당신은 그림책 출판 기획자입니다.', prompt, settings }));
  return {
    id: makeId('market'),
    createdAt: new Date().toISOString(),
    stage,
    targetReader: str(p.targetReader),
    oneLiner: str(p.oneLiner, oneLiner),
    difference: str(p.difference),
    titleIdeas: strList(p.titleIdeas, 5),
    coverIdea: str(p.coverIdea),
    risks: strList(p.risks, 4),
    generatedBy: settings.provider,
  };
}

function demoMarket(book: StoryBook, stage: 'manuscript' | 'final', oneLiner: string): MarketCheck {
  const age = ageGuidelineFor(book.ageGroup);
  return {
    id: makeId('market'),
    createdAt: new Date().toISOString(),
    stage,
    targetReader: `(체험판 어림) ${age.label} 아이와 읽어 주는 어른이에요. 잠자리·도서관에서 어떤 때 고를지 떠올려 보세요.`,
    oneLiner: oneLiner || '"주인공이 ○○하려다 ○○하게 되는 이야기"처럼 한 줄로 적어 보세요.',
    difference: '비슷한 주제의 그림책은 많아요. 이 책만의 장면이나 말버릇 하나를 앞세워 보세요.',
    titleIdeas: stage === 'final' ? [book.title, `${book.title.replace(/\s/g, '').slice(0, 6)}의 하루`] : [],
    coverIdea: stage === 'final' ? '주인공이 가장 하고 싶은 것을 바라보는 순간을 표지로 써 보세요.' : '',
    risks: ['체험판은 원고를 읽지 않은 어림 점검이에요. AI를 연결하면 원고를 읽고 점검해요.'],
    generatedBy: 'demo',
  };
}

// ---------- AI 장면 나누기 ----------

export interface SceneSplitResult {
  /** 새 쪽이 시작하는 문장 번호 (0은 늘 첫 쪽) */
  starts: number[];
  /** 쪽마다 그림 장면 한 줄과 여기서 넘기는 까닭 */
  notes: { scene: string; why: string }[];
  generatedBy: AuthorSettings['provider'];
}

const SCENE_CUE = /^(그때|그런데|그러자|다음 날|이튿날|그날 밤|그날|어느 날|갑자기|한참|드디어|마침내|아침|저녁|밤이)/;

/**
 * 한 쪽에 길게 쓴 글을 그림책 장면으로 나눌 곳을 AI가 고른다.
 * AI에게는 번호 붙인 문장을 주고 '어디서 끊을지'만 받는다 → 글은 한 글자도 바뀌지 않는다.
 */
export async function suggestSceneSplit(params: {
  sentences: string[];
  ageGroup: StoryBook['ageGroup'];
  /** 이 글 말고 책에 이미 있는 쪽 수 */
  otherPages: number;
  settings: AuthorSettings;
}): Promise<SceneSplitResult> {
  const { sentences, ageGroup, otherPages, settings } = params;
  if (sentences.length < 2) throw new Error('나눌 만큼 글이 길지 않아요. 두 문장 이상 써 주세요.');
  const target = Math.max(2, Math.min(sentences.length, RECOMMENDED_SCENES.max - otherPages));
  if (settings.provider === 'demo') return demoSceneSplit(sentences, target);

  const system = `당신은 한국 그림책 편집자이자 아트디렉터입니다. 작가가 한 쪽에 길게 쓴 글을 그림책 장면(펼침면)으로 나눌 곳을 정합니다.
절대 글을 고치거나 다시 쓰지 마세요. 문장 번호만 고릅니다. JSON만 반환하세요.`;
  const age = ageGuidelineFor(ageGroup);
  const prompt = `[읽을 아이] ${age.label} (${age.guide})
[목표] 이 글을 약 ${target}개 장면으로 (그림책 전체는 보통 ${RECOMMENDED_SCENES.min}~${RECOMMENDED_SCENES.max}장면, 이미 다른 쪽이 ${otherPages}개 있어요)
[나누는 기준]
- 장소·시간이 바뀌거나, 새 인물이 나오거나, 그림이 크게 달라지는 곳에서 끊어요.
- 쪽 끝 문장이 다음 장을 넘기고 싶게 끝나면 좋아요 (궁금증, "그러자…").
- 한 장면의 글은 아이 나이에 맞는 길이로. 대사와 그 대사의 반응은 같은 장면에 둬요.
[번호 붙인 문장]
${sentences.map((s, i) => `[${i}] ${s.trim()}`).join('\n')}

다음 JSON으로 답하세요:
{ "pages": [ { "start": 0, "scene": "이 장면 그림 한 줄 (누가 어디서 무엇을)", "why": "여기서 시작하는 까닭 한 줄" } ] }
start는 그 장면이 시작하는 문장 번호이고, 첫 장면은 반드시 0이에요. 작은 번호부터 차례로.`;

  const raw = (await askAiForJson({ system, prompt, settings })) as { pages?: unknown } | null;
  const pages = Array.isArray(raw?.pages) ? (raw!.pages as Record<string, unknown>[]) : [];
  const seen = new Set<number>();
  const picked = pages
    .map((p) => ({
      start: typeof p?.start === 'number' ? Math.round(p.start) : Number(p?.start),
      scene: typeof p?.scene === 'string' ? p.scene.trim() : '',
      why: typeof p?.why === 'string' ? p.why.trim() : '',
    }))
    .filter((p) => Number.isInteger(p.start) && p.start >= 0 && p.start < sentences.length)
    .sort((a, b) => a.start - b.start)
    .filter((p) => (seen.has(p.start) ? false : (seen.add(p.start), true)));
  if (picked.length < 2) throw new Error('AI가 나눌 곳을 제대로 고르지 못했어요. 다시 해 보거나 「문장 수로」를 써 주세요.');
  if (picked[0].start !== 0) picked.unshift({ start: 0, scene: '', why: '' });
  return {
    starts: picked.map((p) => p.start),
    notes: picked.map((p) => ({ scene: p.scene, why: p.why })),
    generatedBy: settings.provider,
  };
}

/** 체험판: 장면이 바뀌는 말(그때·다음 날·갑자기…)과 길이로 어림 */
function demoSceneSplit(sentences: string[], target: number): SceneSplitResult {
  const per = Math.max(1, Math.round(sentences.length / target));
  const starts = [0];
  let since = 0;
  for (let i = 1; i < sentences.length; i += 1) {
    since += 1;
    const cue = SCENE_CUE.test(sentences[i].trim()) && since >= Math.ceil(per / 2);
    if (cue || since >= per) {
      starts.push(i);
      since = 0;
    }
  }
  return {
    starts,
    notes: starts.map((n) => ({
      scene: '',
      why: SCENE_CUE.test(sentences[n].trim()) ? `"${sentences[n].trim().slice(0, 8)}…"에서 장면이 바뀌어요 (체험판 어림)` : '길이로 나눴어요 (체험판 어림)',
    })),
    generatedBy: 'demo',
  };
}
