/**
 * 글쓰기 연습장의 평.
 * - AI는 글을 다시 써 주지 않는다. 고칠 곳에 밑줄을 긋고 질문만 한다.
 * - 그 과제의 기준 1~2개만 '아직 / 거의 / 좋아요'로 본다.
 * - 후하지 않게: '거의'가 평범한 습작이다.
 */
import { PRACTICE_CRITERIA, type PracticeExercise } from '../data/practiceExercises';
import type {
  AuthorSettings,
  PracticeCriterion,
  PracticeFeedback,
  PracticeLevel,
  PracticeMark,
  PracticeUnderline,
} from '../types';
import { askAiForJson } from './aiService';

const LEVELS: PracticeLevel[] = ['notyet', 'almost', 'good'];

function asLevel(v: unknown): PracticeLevel {
  if (typeof v === 'string') {
    if (LEVELS.includes(v as PracticeLevel)) return v as PracticeLevel;
    if (v.includes('좋')) return 'good';
    if (v.includes('거의')) return 'almost';
  }
  return 'notyet';
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

export async function reviewPractice(params: {
  exercise: PracticeExercise;
  text: string;
  /** 고쳐 쓴 글이면 바로 앞 판 */
  previousText?: string;
  settings: AuthorSettings;
}): Promise<PracticeFeedback> {
  const { exercise, text, previousText, settings } = params;
  if (!text.trim()) throw new Error('평을 받을 글을 먼저 써 주세요.');
  if (settings.provider === 'demo') return demoReview(exercise, text, previousText);

  const criteriaLines = exercise.criteria
    .map((c) => `- ${c}: ${PRACTICE_CRITERIA[c].label} — ${PRACTICE_CRITERIA[c].desc}`)
    .join('\n');

  const system = `당신은 한국 그림책 글쓰기 강사이자 아동문학 편집자입니다. 등단을 준비하는 작가 지망생의 연습 글을 봅니다.
꼭 지킬 것:
1) 글을 대신 고쳐 쓰지 마세요. 고친 문장·예시 문장을 절대 쓰지 마세요. 대신 고칠 곳을 원문 그대로 인용하고, 작가가 스스로 답을 찾게 하는 짧은 질문을 하세요.
2) 아래 기준만 보세요. 다른 기준은 말하지 마세요.
3) 후하게 주지 마세요. 평범한 습작은 'almost'(거의)입니다. 'good'(좋아요)은 출판된 그림책에 넣어도 될 만큼일 때만.
4) 쉬운 한국어, 존댓말, 따뜻하지만 정확하게.
JSON만 반환하세요.`;

  const prompt = `[연습 과제] ${exercise.title} — ${exercise.task}
[지킬 것] ${exercise.rules.join(' / ')}
[볼 기준]
${criteriaLines}
${previousText ? `\n[바로 앞 판]\n${previousText}\n` : ''}
[지금 글]
${text}

다음 JSON으로 답하세요:
{
  "marks": [ { "criterion": "${exercise.criteria[0]}", "level": "notyet|almost|good", "note": "왜 그렇게 봤는지 1~2문장${previousText ? ', 앞 판보다 나아진 점이나 그대로인 점 포함' : ''}" } ],
  "underlines": [ { "quote": "지금 글에서 그대로 옮긴 구절(15~40자)", "question": "작가가 스스로 고치게 하는 질문 한 문장" } ],
  "praise": "정말 잘한 점 하나 (원문을 짚어서)",
  "nextFocus": "다음 판에서 하나만 고친다면 무엇을 (질문이나 방향, 고친 문장 없이)"
}
marks는 볼 기준마다 하나씩, underlines는 2~4개(볼 기준에 걸리는 곳을 빠짐없이, 중요한 것부터).`;

  const raw = (await askAiForJson({ system, prompt, settings })) as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') throw new Error('평을 읽지 못했어요. 다시 해 주세요.');

  const marks: PracticeMark[] = exercise.criteria.map((c) => {
    const found = Array.isArray(raw.marks)
      ? (raw.marks as Record<string, unknown>[]).find((m) => m && m.criterion === c)
      : undefined;
    return { criterion: c, level: asLevel(found?.level), note: str(found?.note) };
  });
  // 원문에 없는 인용은 버린다 (지어낸 인용 막기)
  const underlines: PracticeUnderline[] = (Array.isArray(raw.underlines) ? raw.underlines : [])
    .map((u: Record<string, unknown>) => ({ quote: str(u?.quote), question: str(u?.question) }))
    .filter((u) => u.question && (!u.quote || text.includes(u.quote)))
    .slice(0, 4);

  return {
    createdAt: new Date().toISOString(),
    marks,
    underlines,
    praise: str(raw.praise),
    nextFocus: str(raw.nextFocus),
    generatedBy: settings.provider,
  };
}

/** 체험판: 규칙으로 짚는 간단한 평 (밑줄과 질문 모양은 같게) */
function demoReview(exercise: PracticeExercise, text: string, previousText?: string): PracticeFeedback {
  const sentences = text
    .split(/(?<=[.!?。…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const longest = [...sentences].sort((a, b) => b.length - a.length)[0] ?? '';
  const last = sentences[sentences.length - 1] ?? '';
  const feelingHit = ['슬펐', '기뻤', '무서웠', '화가 났', '행복했', '외로웠'].find((w) => text.includes(w));

  const underlines: PracticeUnderline[] = [];
  if (feelingHit) {
    const s = sentences.find((x) => x.includes(feelingHit)) ?? '';
    underlines.push({
      quote: s.slice(0, 40),
      question: `"${feelingHit}…"라고 말하는 대신, 그 마음일 때 손이나 발은 무엇을 하고 있을까요?`,
    });
  }
  if (longest.length > 40) {
    underlines.push({
      quote: longest.slice(0, 40),
      question: `이 문장은 ${longest.length}자예요. 소리 내어 읽을 때 숨이 걸리는 곳은 어디인가요? 어디서 끊으면 좋을까요?`,
    });
  }
  if (underlines.length < 2 && last) {
    underlines.push({
      quote: last.slice(0, 40),
      question: '마지막 문장을 읽은 아이는 어떤 장면을 떠올릴까요? 그 장면이 더 또렷해지려면 무엇이 보여야 할까요?',
    });
  }

  const levelFor = (c: PracticeCriterion): PracticeLevel => {
    if (c === 'showing' && feelingHit) return 'notyet';
    if (c === 'rhythm' && longest.length > 45) return 'notyet';
    return 'almost';
  };

  return {
    createdAt: new Date().toISOString(),
    marks: exercise.criteria.map((c) => ({
      criterion: c,
      level: levelFor(c),
      note: `(체험판 평) ${PRACTICE_CRITERIA[c].desc} — 규칙으로만 본 거라, AI를 연결하면 원문을 짚어 자세히 봐 줘요.${
        previousText ? ' 앞 판과 나란히 놓고 달라진 곳을 소리 내어 읽어 보세요.' : ''
      }`,
    })),
    underlines: underlines.slice(0, 2),
    praise: sentences[0] ? `첫 문장 "${sentences[0].slice(0, 30)}"로 이야기를 열었어요.` : '',
    nextFocus: `다음 판에서는 「${PRACTICE_CRITERIA[exercise.criteria[0]].label}」 하나만 생각하며 고쳐 보세요.`,
    generatedBy: 'demo',
  };
}
