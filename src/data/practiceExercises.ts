/**
 * 글쓰기 연습장 — 기술별 연습 과제.
 * 수업 19강이 '배우기'라면 여기는 '반복 훈련'. 과제마다 제약을 두고,
 * 평가는 그 과제의 기준 1~2개만 본다 (8가지를 다 보면 지친다).
 * 좋은 예는 모두 이 앱에서 새로 쓴 글이다 (명작 원문을 옮기지 않는다).
 */
import type { PracticeCriterion, PracticeLevel } from '../types';

export const PRACTICE_CRITERIA: Record<PracticeCriterion, { label: string; desc: string }> = {
  opening: { label: '첫 문장의 끌림', desc: '첫 줄에서 주인공과 궁금증이 생기는가' },
  childEye: { label: '아이 눈높이', desc: '어른이 내려다보지 않고, 아이가 겪는 말과 시선인가' },
  agency: { label: '주인공의 힘', desc: '주인공이 스스로 움직이고 문제를 푸는가' },
  showing: { label: '보여주기', desc: '감정 이름 대신 행동·소리로 느끼게 하는가' },
  leaveToArt: { label: '그림에 양보', desc: '그림이 보여 줄 것을 글이 되풀이하지 않는가' },
  rhythm: { label: '소리와 리듬', desc: '소리 내어 읽을 때 반복과 숨이 노래처럼 흐르는가' },
  pageTurn: { label: '넘김의 힘', desc: '끝 문장이 다음 장을 넘기고 싶게 하는가' },
  ending: { label: '여운 있는 끝', desc: '교훈을 말하지 않고 마음에 남기며 끝나는가' },
};

export const LEVEL_LABELS: Record<PracticeLevel, string> = {
  notyet: '아직',
  almost: '거의',
  good: '좋아요',
};

export interface PracticeExercise {
  id: string;
  title: string;
  /** 한 줄 설명 */
  skill: string;
  /** 무엇을 쓰는지 (과제) */
  task: string;
  /** 지켜야 할 제약 (화면에 보이고, 숫자 제약은 자동으로 센다) */
  rules: string[];
  maxChars?: number;
  /** 쓰면 안 되는 말 */
  banned?: string[];
  criteria: PracticeCriterion[];
  /** 관련 수업 (lesson id) */
  lessonIds: string[];
  goodExample: string;
  whyGood: string;
  commonMistake: string;
  placeholder: string;
}

const FEELING_WORDS = ['슬펐', '기뻤', '무서웠', '화가 났', '화났', '행복했', '외로웠', '신났', '속상했'];

export const PRACTICE_EXERCISES: PracticeExercise[] = [
  {
    id: 'opening',
    title: '첫 문장 세 가지',
    skill: '첫 줄에서 주인공과 궁금증 만들기',
    task: '같은 이야기의 첫 문장을 세 가지로 써 보세요. 줄을 바꿔 하나씩 써요.',
    rules: ['문장마다 40자 안', '"옛날 옛적에"로 시작하지 않기', '세 문장은 서로 다른 방법으로 (소리·질문·행동 등)'],
    maxChars: 150,
    banned: ['옛날 옛적에'],
    criteria: ['opening', 'childEye'],
    lessonIds: ['lesson-1', 'lesson-4'],
    goodExample: '똑, 똑, 똑. 아침마다 창문을 두드리는 건 비가 아니라 달팽이였어요.',
    whyGood: '소리로 시작해 귀를 열고, "왜 달팽이가?"라는 궁금증이 생겨요.',
    commonMistake: '배경 설명부터 시작해요. "어느 작은 마을에 착한 토끼가 살았어요."는 궁금한 게 없어요.',
    placeholder: '첫 문장 1\n첫 문장 2\n첫 문장 3',
  },
  {
    id: 'rhythm',
    title: '세 번 돌아오는 말',
    skill: '반복과 흉내말로 소리 내어 읽는 맛 만들기',
    task: '같은 말(또는 같은 모양의 문장)이 세 번 돌아오는 짧은 장면을 써 보세요. 세 번째에는 살짝 달라지게요.',
    rules: ['300자 안', '소리·모양 흉내말 2개 이상', '다 쓰면 소리 내어 읽어 보기'],
    maxChars: 300,
    criteria: ['rhythm', 'childEye'],
    lessonIds: ['lesson-3', 'lesson-10'],
    goodExample:
      '"누가 내 모자 봤니?" 아기 곰이 물었어요. 다람쥐는 고개를 도리도리.\n"누가 내 모자 봤니?" 이번엔 부엉이가 눈을 끔뻑끔뻑.\n"누가 내 모자 봤니?" 그때 머리 위에서 작은 목소리가 들렸어요. "여기 있어. 내 집이야."',
    whyGood: '같은 물음이 세 번 돌아와 아이가 따라 외치게 되고, 세 번째에 뜻밖의 대답이 나와요.',
    commonMistake: '반복만 하고 달라지는 게 없어서 지루해져요. 세 번째는 꼭 비틀어 주세요.',
    placeholder: '같은 말이 세 번 돌아오게 써 보세요…',
  },
  {
    id: 'showing',
    title: '감정 이름 쓰지 않기',
    skill: '마음을 행동·소리·말로 보여 주기 (대사 포함)',
    task: '주인공이 아주 슬프거나 무섭거나 신나는 순간을 써 보세요. 그런데 감정 이름은 쓰면 안 돼요.',
    rules: ['400자 안', '"슬펐다·기뻤다·무서웠다·화가 났다·행복했다" 같은 말 쓰지 않기', '대사 한 줄 이상'],
    maxChars: 400,
    banned: FEELING_WORDS,
    criteria: ['showing', 'childEye'],
    lessonIds: ['lesson-11'],
    goodExample:
      '민지는 운동화 끈만 자꾸 만지작거렸어요. 묶었다 풀고, 또 묶었다 풀고.\n"엄마, 오늘은 안 가면 안 돼?" 목소리가 운동화 속으로 들어가 버렸어요.',
    whyGood: '"걱정됐다"라고 말하지 않아도 끈을 만지는 손과 작아지는 목소리로 마음이 보여요.',
    commonMistake: '"너무너무 슬펐어요"처럼 감정을 말해 버리면, 아이가 느낄 틈이 없어요.',
    placeholder: '감정 이름 없이 마음이 보이게 써 보세요…',
  },
  {
    id: 'pageturn',
    title: '넘기고 싶은 끝 문장',
    skill: '펼침면 끝에서 다음 장을 궁금하게 하기',
    task: '두 펼침면을 써 보세요. 첫 펼침면 끝 문장이 다음 장을 넘기고 싶게 끝나야 해요. 펼침면 사이는 빈 줄로 나눠요.',
    rules: ['펼침면마다 120자 안', '첫 펼침면은 답을 주지 않고 끝내기', '빈 줄로 펼침면 나누기'],
    maxChars: 260,
    criteria: ['pageTurn', 'rhythm'],
    lessonIds: ['lesson-7'],
    goodExample: '상자 안에서 바스락 소리가 났어요. 토리는 뚜껑을 아주 조금 열었어요. 그러자…\n\n노란 털 뭉치가 튀어나와 토리 코를 핥았어요. "안녕? 너도 혼자야?"',
    whyGood: '"그러자…"에서 멈춰 아이 손이 저절로 다음 장으로 가요.',
    commonMistake: '한 펼침면 안에서 궁금증을 만들고 바로 풀어 버려요.',
    placeholder: '첫 펼침면…\n\n둘째 펼침면…',
  },
  {
    id: 'cut-half',
    title: '반으로 줄이기',
    skill: '그림이 보여 줄 것은 글에서 빼기',
    task: '예전에 쓴 글(또는 새로 쓴 300~600자 글)을 붙이고 초고로 평을 받은 뒤, 2고에서 절반 길이로 줄여 보세요.',
    rules: ['2고는 초고의 절반 이하', '색·모양·옷차림처럼 그림이 보여 줄 것부터 빼기', '줄이면서 꼭 남길 한 문장 정하기'],
    criteria: ['leaveToArt', 'rhythm'],
    lessonIds: ['lesson-9'],
    goodExample: '(줄이기 전) 빨간 우산을 쓴 작은 여우가 비 오는 골목길을 천천히 걸어가고 있었어요.\n(줄인 뒤) 여우는 천천히 걸었어요. 비가 따라왔어요.',
    whyGood: '빨간 우산·골목길은 그림이 보여 줘요. 글은 그림이 못 하는 "비가 따라왔어요"만 남겼어요.',
    commonMistake: '형용사만 빼고 사건은 그대로 둬서, 짧아져도 그림과 같은 말을 해요.',
    placeholder: '줄일 글을 붙이거나 써 보세요…',
  },
  {
    id: 'same-scene',
    title: '같은 장면 세 번',
    skill: '시점과 목소리 바꿔 보기',
    task: '"처음 유치원에 가는 날 아침"을 세 번 써 보세요. 1) 아이 눈으로 2) 아이가 아끼는 인형 눈으로 3) 아이가 직접 말하듯이. 빈 줄로 나눠요.',
    rules: ['한 번에 100자 안', '세 번 모두 같은 사건', '빈 줄로 나누기'],
    maxChars: 330,
    criteria: ['childEye', 'showing'],
    lessonIds: ['lesson-4', 'lesson-1'],
    goodExample: '(인형의 눈) 가방 속은 깜깜했어요. 지퍼 틈으로 하준이 손가락이 자꾸 들어왔다 나갔어요. 나를 만지면 괜찮아지나 봐요.',
    whyGood: '인형 눈으로 보니 아이의 불안이 "손가락이 자꾸"로 새롭게 보여요.',
    commonMistake: '세 번 모두 말투만 조금 다르고 보는 눈은 같아요.',
    placeholder: '1) 아이 눈으로…\n\n2) 인형 눈으로…\n\n3) 아이가 직접…',
  },
  {
    id: 'ending',
    title: '교훈 말하지 않는 끝',
    skill: '마지막 두 문장에 여운 남기기',
    task: '이야기의 마지막 장면을 써 보세요. 끝 두 문장이 마음에 남아야 해요. 교훈은 말하지 않아요.',
    rules: ['250자 안', '"~해야 해요", "~란 걸 알았어요" 같은 교훈 문장 쓰지 않기', '주인공이 직접 한 행동으로 끝내기'],
    maxChars: 250,
    banned: ['알게 되었', '깨달았', '해야 해요', '란 걸 알았', '소중하다는'],
    criteria: ['ending', 'agency'],
    lessonIds: ['lesson-2', 'lesson-12'],
    goodExample: '그날 밤, 도도는 처음으로 불을 끄고 누웠어요. 그리고 창밖 달에게 작게 손을 흔들었어요.',
    whyGood: '"용기를 냈다"고 말하지 않고, 불을 끄고 손을 흔드는 행동으로 변화를 보여 줘요.',
    commonMistake: '마지막에 "그래서 친구는 소중하다는 걸 알았어요"라고 정리해 버려요.',
    placeholder: '마지막 장면을 써 보세요…',
  },
  {
    id: 'spread14',
    title: '14펼침면 한 줄씩',
    skill: '그림책 32쪽 구조로 이야기 짜기',
    task: '이야기 하나를 14줄로 써 보세요. 한 줄이 한 펼침면이에요. 각 줄은 한두 문장이에요.',
    rules: ['14줄 (줄 수를 자동으로 세요)', '1~2줄에 주인공과 바람, 10~12줄에 가장 큰 고비', '주인공이 스스로 풀기'],
    maxChars: 700,
    criteria: ['pageTurn', 'agency'],
    lessonIds: ['lesson-7', 'lesson-8'],
    goodExample: '1. 꼬마 두더지는 해를 한 번도 본 적이 없어요.\n2. "해는 얼마나 클까?" 두더지는 위로, 위로 땅을 팠어요.\n…\n14. 두더지는 해를 닮은 민들레 옆에 새 굴을 팠어요.',
    whyGood: '첫 줄에 바람이 있고, 마지막 줄이 첫 줄과 이어져 둥글게 끝나요.',
    commonMistake: '앞에서 설명이 길어 고비가 13~14줄에 몰려요.',
    placeholder: '1.\n2.\n3.\n…\n14.',
  },
  {
    id: 'borrow',
    title: '구조만 빌려 쓰기',
    skill: '좋아하는 그림책의 뼈대로 내 이야기 쓰기',
    task: '"하나씩 쌓이는 이야기"(누적 반복) 뼈대로 써 보세요. 등장인물이 하나씩 늘어나고, 마지막에 와르르 무너지거나 뒤집혀요. 남의 문장은 쓰지 않고 뼈대만 빌려요.',
    rules: ['400자 안', '등장인물 4명 이상이 하나씩 더해지기', '마지막에 뒤집기'],
    maxChars: 400,
    criteria: ['rhythm', 'agency'],
    lessonIds: ['lesson-3'],
    goodExample: '생쥐가 썰매에 탔어요. 개구리도 "나도!" 탔어요. 토끼도 "나도!" 탔어요. 곰도 "나도!" 탔어요.\n썰매가 끼익… 그대로 멈췄어요. 그러자 생쥐가 내려서 밀었어요. 영차!',
    whyGood: '"나도!"가 쌓이며 리듬이 생기고, 가장 작은 생쥐가 푸는 뒤집기가 있어요.',
    commonMistake: '인물만 늘어나고 쌓이는 말(후렴)이 없어 리듬이 안 생겨요.',
    placeholder: '하나씩 쌓이는 이야기를 써 보세요…',
  },
  {
    id: 'free',
    title: '자유 다듬기',
    skill: '이미 쓴 글을 연습장에서 다듬기',
    task: '오늘의 10분 글이나 수업 실습 글을 가져와 다듬어요. 고칠 기준 하나를 정하고 고쳐 써요.',
    rules: ['800자 안', '한 번에 하나만 고치기'],
    maxChars: 800,
    criteria: ['showing', 'rhythm'],
    lessonIds: [],
    goodExample: '',
    whyGood: '',
    commonMistake: '한꺼번에 다 고치려다 원래 좋은 점까지 잃어요.',
    placeholder: '다듬을 글을 써 보세요…',
  },
];

export function findExercise(id: string): PracticeExercise {
  return PRACTICE_EXERCISES.find((e) => e.id === id) ?? PRACTICE_EXERCISES[PRACTICE_EXERCISES.length - 1];
}

/** 수업 강에 이어지는 연습 과제 (없으면 undefined) */
export function exerciseForLesson(lessonId: string): PracticeExercise | undefined {
  return PRACTICE_EXERCISES.find((e) => e.lessonIds[0] === lessonId) ??
    PRACTICE_EXERCISES.find((e) => e.lessonIds.includes(lessonId));
}

/** 제약 점검: 글자 수·금지어·줄 수 */
export function checkRules(exercise: PracticeExercise, text: string, firstDraft?: string) {
  const chars = text.replace(/\s/g, '').length;
  const bannedFound = (exercise.banned ?? []).filter((w) => text.includes(w));
  const lines = text.split('\n').filter((l) => l.trim()).length;
  const halfTarget =
    exercise.id === 'cut-half' && firstDraft ? Math.floor(firstDraft.replace(/\s/g, '').length / 2) : undefined;
  return { chars, bannedFound, lines, halfTarget };
}
