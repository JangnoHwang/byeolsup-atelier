import type { AgeGroup, RhythmReport, SentenceAnalysis } from '../types';

export const RECOMMENDED_MAX_CHARS: Record<AgeGroup, number> = {
  toddler: 24,
  kindergarten: 34,
  elementary: 52,
};

const CHARS_PER_MINUTE = 210;

/**
 * 동화 구연에 자주 쓰이는 대표 의성어·의태어 사전 (90개+)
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
  '깡총깡총',
  '껑충껑충',
  '폴짝폴짝',
  '데굴데굴',
  '데구르르',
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

function buildLongSentenceSuggestion(sentence: string, maxChars: number): string {
  // 1. 쉼표가 있으면 쉼표 지점에서 끊기 제안
  const commaIndex = sentence.indexOf(',');
  if (commaIndex >= 6 && commaIndex <= maxChars) {
    const firstPart = sentence.slice(0, commaIndex).trim();
    return `쉼표('${firstPart},') 뒤에서 마침표로 한 호흡 끊어 읽으면 아이가 내용을 훨씬 쉽게 따라가요.`;
  }

  // 2. 연결 접속어 앞이나 연결 어미 지점 탐색
  const connectors = ['그래서 ', '그런데 ', '그리고 ', '하지만 ', '그러자 ', '그러고는 '];
  for (const conn of connectors) {
    const idx = sentence.indexOf(conn);
    if (idx > 6) {
      return `'${conn.trim()}' 앞에서 두 문장으로 나누면 구연할 때 숨 고르기가 편해져요.`;
    }
  }

  // 3. '~고 ', '~서 ', '~는데 ' 같은 연결 어미 지점 탐색
  const clauseMatch = sentence.match(/^(.{8,}?(?:고|서|는데|더니|면서))\s+(.+)$/);
  if (clauseMatch) {
    return `'${clauseMatch[1]}' 부분에서 문장을 마치고 새 문장으로 이어가 보세요. (권장 ${maxChars}자 이내)`;
  }

  return `권장 길이(${maxChars}자)보다 길어 한 호흡에 읽기 벅찰 수 있어요. 짧은 두 문장으로 나누어 보세요.`;
}

function detectRepetitionRhythm(sentences: string[]): boolean {
  if (sentences.length === 0) return false;

  // 1. 문장 내부에서 쉼표나 공백으로 이어진 동일 어구 반복 (예: "한 걸음, 한 걸음", "조금씩 조금씩")
  for (const sentence of sentences) {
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

export function detectMimeticWords(text: string): string[] {
  if (!text.trim()) return [];
  const found: string[] = [];
  const seen = new Set<string>();

  for (const word of KOREAN_MIMETIC_WORDS) {
    if (text.includes(word) && !seen.has(word)) {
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

export function analyzeStoryRhythm(text: string, ageGroup: AgeGroup): RhythmReport {
  const recommendedMaxChars = RECOMMENDED_MAX_CHARS[ageGroup];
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

  const sentences: SentenceAnalysis[] = rawSentences.map((sentence) => {
    const charCount = sentence.length;
    const isTooLong = charCount > recommendedMaxChars;
    return {
      text: sentence,
      charCount,
      isTooLong,
      suggestion: isTooLong
        ? buildLongSentenceSuggestion(sentence, recommendedMaxChars)
        : undefined,
    };
  });

  const totalChars = sentences.reduce((sum, s) => sum + s.charCount, 0);
  const sentenceCount = sentences.length;
  const avgCharsPerSentence = Math.round((totalChars / sentenceCount) * 10) / 10;
  const estimatedReadSeconds = Math.max(
    1,
    Math.round((totalChars / CHARS_PER_MINUTE) * 60)
  );
  const detectedMimeticWords = detectMimeticWords(text);
  const hasRepetitionRhythm = detectRepetitionRhythm(rawSentences);

  const longCount = sentences.filter((s) => s.isTooLong).length;
  const longRatio = longCount / sentenceCount;

  let scoreLabel: RhythmReport['scoreLabel'];
  let summaryMessage: string;

  if (longRatio === 0 && avgCharsPerSentence <= recommendedMaxChars * 0.9) {
    scoreLabel = '아주 좋아요';
    summaryMessage =
      detectedMimeticWords.length > 0 || hasRepetitionRhythm
        ? `아이 귀에 쏙쏙 들어오는 길이예요! 생생한 표현(${detectedMimeticWords.slice(0, 3).join(', ') || '반복 리듬'}) 덕분에 구연할 때 리듬감이 살아납니다.`
        : '문장 호흡이 아주 편안해서 막힘없이 낭독할 수 있어요. 의성어·의태어를 하나쯤 더하면 그림이 더 또렷해집니다.';
  } else if (longRatio <= 0.35 && avgCharsPerSentence <= recommendedMaxChars * 1.15) {
    scoreLabel = '조금 다듬어요';
    summaryMessage = `전체 흐름은 좋지만 ${longCount}개 문장이 권장 길이(${recommendedMaxChars}자)를 조금 넘었어요. 긴 문장만 둘로 나누면 낭독 호흡이 훨씬 부드러워집니다.`;
  } else {
    scoreLabel = '숨 고르기가 필요해요';
    summaryMessage = `한 번에 읽기에 긴 문장이 ${longCount}개 있어요. 쉼표나 접속어 앞에서 문장을 짧게 끊어 주면 아이의 집중력이 오래 유지됩니다.`;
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
