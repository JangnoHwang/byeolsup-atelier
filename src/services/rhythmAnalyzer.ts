import type { AgeGroup, RhythmReport, SentenceAnalysis } from '../types';

/**
 * 연령별 한 문장 권장 글자 수(공백 포함).
 * 영유아(만 2~4세) 25자 · 유아(만 4~6세) 35자 · 초등 저학년(만 7~9세) 50자 이하.
 */
export const RECOMMENDED_MAX_CHARS: Record<AgeGroup, number> = {
  toddler: 25,
  kindergarten: 35,
  elementary: 50,
};

/**
 * 이 길이를 넘으면 '나눠요'(꼭 둘로 나누기) 판정.
 * 권장 길이 초과 ~ 경고선 이하는 '조금 길어요'.
 */
export const WARNING_MAX_CHARS: Record<AgeGroup, number> = {
  toddler: 32,
  kindergarten: 45,
  elementary: 65,
};

/** 연령별 낭독 속도(공백 포함 글자/분). 어린 아이일수록 천천히 읽어 줍니다. */
export const CHARS_PER_MINUTE: Record<AgeGroup, number> = {
  toddler: 180,
  kindergarten: 220,
  elementary: 260,
};

/** 문장과 문장 사이 쉼(초) */
export const SENTENCE_PAUSE_SECONDS = 0.5;
/** 쪽을 넘기며 그림을 보여 주는 시간(초) */
export const PAGE_TURN_SECONDS = 2;

export type SentenceLengthLevel = 'good' | 'slightlyLong' | 'split';

/** 문장 길이 두 단계 판정: 권장 이하 '좋음', 경고선 초과 '나눠요', 그 사이 '조금 길어요' */
export function getSentenceLengthLevel(
  charCount: number,
  ageGroup: AgeGroup
): SentenceLengthLevel {
  if (charCount <= RECOMMENDED_MAX_CHARS[ageGroup]) return 'good';
  if (charCount > WARNING_MAX_CHARS[ageGroup]) return 'split';
  return 'slightlyLong';
}

/** 표준어가 아닌 표기 → 표준어 안내 (목록에는 감지용으로 함께 둡니다) */
export const NONSTANDARD_MIMETIC_SPELLINGS: Readonly<Record<string, string>> = {
  깡총깡총: '깡충깡충',
  데구르르: '데구루루',
};

/**
 * 동화 구연에 자주 쓰이는 대표 의성어·의태어 사전 (100개+)
 * 긴 표현을 먼저 배치해 부분 일치보다 온전한 단어를 우선 감지합니다.
 */
export const KOREAN_MIMETIC_WORDS: readonly string[] = [
  // 빛·모양·느낌
  '반짝반짝',
  '깜빡깜빡',
  '초롱초롱',
  '반질반질',
  '반들반들',
  '몽실몽실',
  '뭉게뭉게',
  '보들보들',
  '폭신폭신',
  '말랑말랑',
  '쫀득쫀득',
  '바삭바삭',
  '오돌토돌',
  '동글동글',
  '뾰족뾰족',
  '올망졸망',
  // 움직임·걸음
  '사뿐사뿐',
  '살금살금',
  '아장아장',
  '뒤뚱뒤뚱',
  '깡충깡충',
  '깡총깡총', // 비표준 표기(표준어: 깡충깡충) — 감지 후 안내
  '껑충껑충',
  '폴짝폴짝',
  '데굴데굴',
  '데구루루',
  '데구르르', // 비표준 표기(표준어: 데구루루) — 감지 후 안내
  '구불구불',
  '빙글빙글',
  '뱅글뱅글',
  '흔들흔들',
  '살랑살랑',
  '팔랑팔랑',
  '너풀너풀',
  '펄럭펄럭',
  '어슬렁어슬렁',
  '엉금엉금',
  '꾸벅꾸벅',
  '성큼성큼',
  '터벅터벅',
  '부리나케',
  '사르르',
  '스르르',
  '스르륵',
  // 소리·자연
  '보글보글',
  '바글바글',
  '지글지글',
  '딩동딩동',
  '짤랑짤랑',
  '딸랑딸랑',
  '째깍째깍',
  '주룩주룩',
  '추적추적',
  '주르륵',
  '찰랑찰랑',
  '소복소복',
  '후두둑',
  '철썩',
  '첨벙첨벙',
  '산들산들',
  '바스락바스락',
  '부스럭부스럭',
  '사각사각',
  '뽀드득뽀드득',
  '개굴개굴',
  '부엉부엉',
  '뻐꾹뻐꾹',
  '삐약삐약',
  '우르르',
  '쨍그랑',
  '꼬끼오',
  // 감정·표정·생활
  '두근두근',
  '콩닥콩닥',
  '간질간질',
  '토닥토닥',
  '쓰담쓰담',
  '훌쩍훌쩍',
  '방긋방긋',
  '생글생글',
  '방글방글',
  '소곤소곤',
  '속닥속닥',
  '웅성웅성',
  '시끌벅적',
  '조용조용',
  '새근새근',
  '오물오물',
  '으쌰으쌰',
  '하하호호',
  // 짧은 핵심 의성어·의태어
  '반짝',
  '톡톡',
  '똑똑',
  '콩콩',
  '쿵쿵',
  '둥둥',
  '졸졸',
  '솔솔',
  '쌩쌩',
  '쏴아',
  '풍덩',
  '퐁당',
  '폴짝',
  '꼬옥',
  '활짝',
  '빙긋',
  '깔깔',
  '쿨쿨',
  '하암',
  '꼬르륵',
  '냠냠',
  '멍멍',
  '야옹',
  '짹짹',
  '맴맴',
  '휘잉',
  '엉엉',
  '훨훨',
  '쑥쑥',
  '꿀꺽',
  '꽁꽁',
  '쾅',
];

/**
 * 구두점(., !, ?) 및 줄바꿈을 기준으로 한국어 동화 문장을 분리합니다.
 */
export function splitKoreanSentences(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split(/\n+/);
  const results: string[] = [];

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;

    // 문장 종결 부호(. ! ? …) 뒤에 닫는 따옴표가 붙은 경우까지 한 문장으로 묶어 분리
    const matched = trimmedLine.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*)?/g);
    if (!matched) {
      results.push(trimmedLine);
      continue;
    }

    for (const part of matched) {
      const cleaned = part.replace(/\s+/g, ' ').trim();
      if (cleaned) {
        results.push(cleaned);
      }
    }
  }

  return results;
}

function buildLongSentenceSuggestion(
  sentence: string,
  maxChars: number,
  level: SentenceLengthLevel
): string {
  const prefix = level === 'split' ? '나눠요: ' : '조금 길어요: ';

  // 1. 쉼표가 있으면 쉼표 지점에서 끊기 제안
  const commaIndex = sentence.indexOf(',');
  if (commaIndex >= 6 && commaIndex <= maxChars) {
    const firstPart = sentence.slice(0, commaIndex).trim();
    return `${prefix}쉼표('${firstPart},') 뒤에서 마침표로 한 호흡 끊어 읽으면 아이가 내용을 훨씬 쉽게 따라가요.`;
  }

  // 2. 연결 접속어 앞이나 연결 어미 지점 탐색
  const connectors = ['그래서 ', '그런데 ', '그리고 ', '하지만 ', '그러자 ', '그러고는 '];
  for (const conn of connectors) {
    const idx = sentence.indexOf(conn);
    if (idx > 6) {
      return `${prefix}'${conn.trim()}' 앞에서 두 문장으로 나누면 구연할 때 숨 고르기가 편해져요.`;
    }
  }

  // 3. '~고 ', '~서 ', '~는데 ' 같은 연결 어미 지점 탐색
  const clauseMatch = sentence.match(/^(.{8,}?(?:고|서|는데|더니|면서))\s+(.+)$/);
  if (clauseMatch) {
    return `${prefix}'${clauseMatch[1]}' 부분에서 문장을 마치고 새 문장으로 이어가 보세요. (권장 ${maxChars}자 이하)`;
  }

  return level === 'split'
    ? `${prefix}권장 길이(${maxChars}자)보다 한참 길어 한 호흡에 읽기 벅차요. 짧은 두 문장으로 나누어 보세요.`
    : `${prefix}권장 길이(${maxChars}자)를 살짝 넘었어요. 꾸미는 말을 덜거나 둘로 나누면 더 편하게 읽혀요.`;
}

/** "톡, 톡" · "쾅! 쾅!"처럼 쉼표·공백으로 띄운 1~3글자 반복을 찾습니다. */
const SPACED_REPEAT_PATTERN = /(^|[^가-힣])([가-힣]{1,3})[,!~…\s]+\2(?=[^가-힣]|$)/;

function detectRepetitionRhythm(sentences: string[]): boolean {
  if (sentences.length === 0) return false;

  // 1. 문장 내부에서 쉼표나 공백으로 이어진 동일 어구 반복 (예: "한 걸음, 한 걸음", "조금씩 조금씩", "톡, 톡")
  for (const sentence of sentences) {
    if (SPACED_REPEAT_PATTERN.test(sentence)) {
      return true;
    }

    const words = sentence
      .replace(/[.,!?…"“”'’]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);

    for (let i = 0; i < words.length - 1; i += 1) {
      if (words[i] === words[i + 1]) {
        return true;
      }
    }

    // 2어절 구 반복 (예: "한 걸음 한 걸음")
    for (let i = 0; i <= words.length - 4; i += 1) {
      if (words[i] === words[i + 2] && words[i + 1] === words[i + 3]) {
        return true;
      }
    }
  }

  // 2. 인접한 두 문장이 같은 첫 어절 또는 유사한 후렴 어미(2글자+)로 반복되는 리듬
  if (sentences.length >= 2) {
    for (let i = 0; i < sentences.length - 1; i += 1) {
      const aTokens = sentences[i].replace(/[.,!?…"“”'’]/g, '').trim().split(/\s+/);
      const bTokens = sentences[i + 1].replace(/[.,!?…"“”'’]/g, '').trim().split(/\s+/);
      if (aTokens.length > 0 && bTokens.length > 0) {
        if (aTokens[0].length >= 2 && aTokens[0] === bTokens[0]) {
          return true;
        }
        const aLast = aTokens[aTokens.length - 1];
        const bLast = bTokens[bTokens.length - 1];
        if (aLast.length >= 2 && aLast === bLast) {
          return true;
        }
      }
    }
  }

  return false;
}

/** '똑똑하다', '톡톡히'처럼 뒤에 하/한/히/해가 붙으면 의성어가 아니므로 세지 않습니다. */
const NOT_MIMETIC_WHEN_FOLLOWED: Readonly<Record<string, RegExp>> = {
  똑똑: /^[하한히해]/,
  톡톡: /^[하한히해]/,
};

function containsMimeticWord(text: string, word: string): boolean {
  const exclude = NOT_MIMETIC_WHEN_FOLLOWED[word];
  let from = 0;
  while (from <= text.length) {
    const idx = text.indexOf(word, from);
    if (idx < 0) return false;
    if (!exclude || !exclude.test(text.slice(idx + word.length))) {
      return true;
    }
    from = idx + 1;
  }
  return false;
}

export function detectMimeticWords(text: string): string[] {
  if (!text.trim()) return [];
  // "톡, 톡" · "깡충, 깡충"처럼 띄어 쓴 반복을 붙여 써서 목록과 맞춰 봅니다.
  const normalized = text.replace(
    new RegExp(SPACED_REPEAT_PATTERN.source, 'g'),
    (_m, lead: string, unit: string) => `${lead}${unit}${unit}`
  );
  const found: string[] = [];
  const seen = new Set<string>();

  for (const word of KOREAN_MIMETIC_WORDS) {
    if (!seen.has(word) && containsMimeticWord(normalized, word)) {
      // 이미 더 긴 복합어(예: '반짝반짝')가 포함되었으면 짧은 부분어('반짝') 중복 제외
      const coveredByLonger = found.some((existing) => existing.includes(word));
      if (!coveredByLonger) {
        seen.add(word);
        found.push(word);
      }
    }
  }

  return found;
}

/**
 * 예상 낭독 시간(초): 연령별 속도 + 문장 사이 쉼 0.5초 + 쪽 넘김 2초(쪽 수만큼).
 * 한 쪽만 분석할 때는 pageTurns 기본값 0(쪽 넘김 제외).
 */
export function estimateReadSeconds(
  text: string,
  ageGroup: AgeGroup = 'kindergarten',
  pageTurns = 0
): number {
  const sentences = splitKoreanSentences(text);
  if (sentences.length === 0) return 0;
  const chars = sentences.reduce((sum, s) => sum + s.length, 0);
  const seconds =
    (chars / CHARS_PER_MINUTE[ageGroup]) * 60 +
    Math.max(0, sentences.length - 1) * SENTENCE_PAUSE_SECONDS +
    Math.max(0, pageTurns) * PAGE_TURN_SECONDS;
  return Math.max(1, Math.round(seconds));
}

/** 책 전체 낭독 시간(초): 쪽마다 낭독 + 쪽 사이 넘김 2초 */
export function estimateBookReadSeconds(
  pageTexts: string[],
  ageGroup: AgeGroup = 'kindergarten'
): number {
  const filled = pageTexts.filter((t) => t.trim());
  if (filled.length === 0) return 0;
  const reading = filled.reduce((sum, t) => sum + estimateReadSeconds(t, ageGroup), 0);
  return reading + (filled.length - 1) * PAGE_TURN_SECONDS;
}

export interface ManuscriptPaperCount {
  /** 공백 포함 글자 수(줄바꿈 제외) */
  charCount: number;
  /** 단순 계산: 글자 수 ÷ 200 (소수 첫째 자리) */
  simpleSheets: number;
  /** 원고지에 실제로 쓰는 줄 수(20칸 기준, 문단 첫 칸 들여쓰기·문단 끝 남은 칸 포함) */
  lines: number;
  /** 줄 수 기준 매수(10줄 = 1매, 소수 첫째 자리) */
  sheets: number;
}

/**
 * 200자 원고지(20칸 × 10줄) 매수 계산.
 * 문단마다 첫 칸을 비우고 시작하며, 문단이 끝난 줄의 남은 칸은 버린 것으로 셉니다.
 */
export function countManuscriptPaper(text: string): ManuscriptPaperCount {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);
  const charCount = paragraphs.reduce((sum, p) => sum + p.length, 0);
  const lines = paragraphs.reduce((sum, p) => sum + Math.ceil((p.length + 1) / 20), 0);
  return {
    charCount,
    simpleSheets: Math.round((charCount / 200) * 10) / 10,
    lines,
    sheets: Math.round((lines / 10) * 10) / 10,
  };
}

export function analyzeStoryRhythm(text: string, ageGroup: AgeGroup): RhythmReport {
  const recommendedMaxChars = RECOMMENDED_MAX_CHARS[ageGroup];
  const warningMaxChars = WARNING_MAX_CHARS[ageGroup];
  const rawSentences = splitKoreanSentences(text);

  if (rawSentences.length === 0) {
    return {
      ageGroup,
      totalChars: 0,
      sentenceCount: 0,
      avgCharsPerSentence: 0,
      recommendedMaxChars,
      estimatedReadSeconds: 0,
      sentences: [],
      detectedMimeticWords: [],
      hasRepetitionRhythm: false,
      summaryMessage: '원고를 입력하면 연령대에 맞는 문장 호흡과 리듬감을 분석해 드립니다.',
      scoreLabel: '조금 다듬어요',
    };
  }

  // isTooLong = 권장 길이 초과('조금 길어요' + '나눠요'). 어느 단계인지는 suggestion 앞머리로 알려 줍니다.
  const levels: SentenceLengthLevel[] = [];
  const sentences: SentenceAnalysis[] = rawSentences.map((sentence) => {
    const charCount = sentence.length;
    const level = getSentenceLengthLevel(charCount, ageGroup);
    levels.push(level);
    const isTooLong = level !== 'good';
    return {
      text: sentence,
      charCount,
      isTooLong,
      suggestion: isTooLong
        ? buildLongSentenceSuggestion(sentence, recommendedMaxChars, level)
        : undefined,
    };
  });

  const totalChars = sentences.reduce((sum, s) => sum + s.charCount, 0);
  const sentenceCount = sentences.length;
  const avgCharsPerSentence = Math.round((totalChars / sentenceCount) * 10) / 10;
  const estimatedReadSeconds = estimateReadSeconds(text, ageGroup);
  const detectedMimeticWords = detectMimeticWords(text);
  const hasRepetitionRhythm = detectRepetitionRhythm(rawSentences);

  const splitCount = levels.filter((l) => l === 'split').length;
  const slightCount = levels.filter((l) => l === 'slightlyLong').length;
  const splitRatio = splitCount / sentenceCount;

  let scoreLabel: RhythmReport['scoreLabel'];
  let summaryMessage: string;

  if (splitCount === 0 && slightCount === 0) {
    scoreLabel = '아주 좋아요';
    summaryMessage =
      detectedMimeticWords.length > 0 || hasRepetitionRhythm
        ? `아이 귀에 쏙쏙 들어오는 길이예요! 생생한 표현(${detectedMimeticWords.slice(0, 3).join(', ') || '반복 리듬'}) 덕분에 구연할 때 리듬감이 살아납니다.`
        : '문장 호흡이 아주 편안해서 막힘없이 낭독할 수 있어요. 의성어·의태어를 하나쯤 더하면 그림이 더 또렷해집니다.';
  } else if (splitRatio <= 0.25 && avgCharsPerSentence <= warningMaxChars) {
    scoreLabel = '조금 다듬어요';
    const parts: string[] = [];
    if (slightCount > 0) parts.push(`조금 긴 문장 ${slightCount}개`);
    if (splitCount > 0) parts.push(`나눠야 할 문장 ${splitCount}개`);
    summaryMessage = `전체 흐름은 좋아요. 권장 길이(${recommendedMaxChars}자)를 넘은 ${parts.join(', ')}만 다듬으면 낭독 호흡이 훨씬 부드러워집니다.`;
  } else {
    scoreLabel = '숨 고르기가 필요해요';
    summaryMessage = `한 번에 읽기에 너무 긴 문장(${warningMaxChars}자 초과)이 ${splitCount}개 있어요. 쉼표나 접속어 앞에서 문장을 짧게 끊어 주면 아이의 집중력이 오래 유지됩니다.`;
  }

  const spellingNotes = detectedMimeticWords
    .filter((w) => NONSTANDARD_MIMETIC_SPELLINGS[w])
    .map((w) => `'${w}' → 표준어 '${NONSTANDARD_MIMETIC_SPELLINGS[w]}'`);
  if (spellingNotes.length > 0) {
    summaryMessage += ` (맞춤법: ${spellingNotes.join(', ')})`;
  }

  return {
    ageGroup,
    totalChars,
    sentenceCount,
    avgCharsPerSentence,
    recommendedMaxChars,
    estimatedReadSeconds,
    sentences,
    detectedMimeticWords,
    hasRepetitionRhythm,
    summaryMessage,
    scoreLabel,
  };
}
