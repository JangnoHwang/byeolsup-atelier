import type {
  AgeGroup,
  ArtStyleId,
  AuthorSettings,
  CharacterCard,
  CoachingFeedback,
  CoachingRubricScores,
  ManuscriptDiagnosis,
  ManuscriptDiagnosisItem,
  StoryBook,
  StoryGenerationInput,
  StoryPage,
  WorldCard,
} from '../types';
import { generateDemoIllustration } from './demoIllustrator';
import { analyzeStoryRhythm } from './rhythmAnalyzer';

const ART_STYLE_PROMPTS: Record<ArtStyleId, { ko: string; en: string }> = {
  watercolor: {
    ko: '투명하고 포근한 수채화',
    en: 'warm children picture book watercolor illustration, soft wet-on-wet paper texture, gentle pastel washes',
  },
  pastel: {
    ko: '부드러운 소프트 파스텔',
    en: 'cozy soft pastel children book illustration, dreamy chalk texture, warm ambient light',
  },
  'colored-pencil': {
    ko: '아날로그 색연필 스케치',
    en: 'hand-drawn colored pencil children book illustration, delicate cross-hatching on cream sketch paper',
  },
  'paper-collage': {
    ko: '종이 오려 붙이기 콜라주',
    en: 'tactile cut-paper collage picture book illustration, layered textured craft paper with soft shadows',
  },
  gouache: {
    ko: '선명하고 따뜻한 구아슈',
    en: 'rich matte gouache children book illustration, expressive warm brushstrokes, folk-tale charm',
  },
};

const AGE_GUIDELINES: Record<
  AgeGroup,
  { label: string; guide: string; sentencesPerPage: string }
> = {
  toddler: {
    label: '영유아 (만 2~4세)',
    guide: '한 문장 25자 이하의 아주 짧고 리드미컬한 문장, 의성어·의태어와 반복 구절 중심',
    sentencesPerPage: '1~2문장',
  },
  kindergarten: {
    label: '유아 (만 4~6세)',
    guide: '한 문장 35자 이하, 다정한 대화문과 생생한 감각 묘사, 다음 장이 궁금해지는 전환',
    sentencesPerPage: '2~4문장',
  },
  elementary: {
    label: '초등 저학년 (만 7~9세)',
    guide: '한 문장 50자 이하, 인물의 내면 감정과 성장 서사가 살아있는 따뜻한 동화 문체',
    sentencesPerPage: '4~6문장',
  },
};

function getAgeGuideline(ageGroup: AgeGroup) {
  return AGE_GUIDELINES[ageGroup] ?? AGE_GUIDELINES.kindergarten;
}

/** 다른 서비스(그림책 길잡이 등)에서 쓰는 연령 기준 */
export function ageGuidelineFor(ageGroup: AgeGroup) {
  return getAgeGuideline(ageGroup);
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function stripMarkdownCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseJsonSafely<T>(rawText: string): T {
  const cleaned = stripMarkdownCodeFence(rawText);
  const tryParse = (candidate: string): T | null => {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // 가끔 포함되는 trailing comma 완화
      try {
        const noTrailing = candidate.replace(/,\s*([}\]])/g, '$1');
        return JSON.parse(noTrailing) as T;
      } catch {
        return null;
      }
    }
  };

  const direct = tryParse(cleaned);
  if (direct !== null) return direct;

  // 응답 앞뒤에 설명 문구나 thinking 잔여물이 섞였을 때 가장 바깥쪽 JSON 객체 추출
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end > start) {
    const extracted = tryParse(cleaned.slice(start, end + 1));
    if (extracted !== null) return extracted;
  }
  throw new Error('AI의 답을 해석하지 못했어요. 다른 모델(예: gemini-3.8-flash)을 고르거나 다시 해 주세요.');
}

// 2026-12 기준 Google 공식 문서에서 살아 있는 모델 (위에서부터 차례로 시도)
// 글: 3.8 Flash(최신 안정판) → 3.6 Flash → 3.5 Flash-Lite
// 그림: Nano Banana 2(3.1 Flash Image) → Nano Banana 2.1 → 2 Lite → 옛 2.5(2027-03 종료 예정)
// 그림 한 장 대략 요금(원). Google 공식 요금표 2026-12 기준, 1K(1024px) 그림, 1달러 ≈ 1,400원.
const IMAGE_WON_PER_PICTURE: Record<string, number> = {
  'gemini-3.1-flash-image': 95,
  'gemini-nano-banana-2.1': 50,
  'gemini-3.1-flash-lite-image': 50,
  'gemini-3-pro-image': 190,
  'gemini-2.5-flash-image': 55,
};

/** 지금 설정으로 그림 한 장에 드는 대략의 원화 요금 (모르면 null) */
export function estimateImageWon(
  settings: Pick<AuthorSettings, 'provider' | 'geminiImageModel'>
): number | null {
  if (settings.provider === 'demo') return 0;
  if (settings.provider === 'openai') return null;
  return IMAGE_WON_PER_PICTURE[settings.geminiImageModel.trim()] ?? null;
}

export const GEMINI_TEXT_FALLBACKS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
];
export const GEMINI_IMAGE_FALLBACKS = [
  'gemini-3.1-flash-image',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
];

function buildGeminiCandidateModels(primary: string, fallbacks: string[]): string[] {
  const list: string[] = [];
  for (const model of [primary, ...fallbacks]) {
    const trimmed = model.trim();
    if (trimmed && !list.includes(trimmed)) {
      list.push(trimmed);
    }
  }
  return list;
}

const DEFAULT_FAMILY_PROXY_ORIGIN = 'https://byeolsup-atelier.vercel.app';

export function resolveFamilyProxyUrl(settings: Pick<AuthorSettings, 'familyProxyBaseUrl'>): string {
  const custom = settings.familyProxyBaseUrl.trim().replace(/\/+$/, '');
  if (custom) {
    return `${custom}/api/gemini`;
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    // Vercel HTTPS 배포 환경에서는 동일 오리진 /api/gemini 사용
    if (
      (protocol === 'https:' || protocol === 'http:') &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1' &&
      !hostname.startsWith('192.168.') &&
      !hostname.startsWith('10.')
    ) {
      return '/api/gemini';
    }
  }
  // Capacitor 앱 또는 로컬 PC에서는 배포된 Vercel 프록시 호출
  return `${DEFAULT_FAMILY_PROXY_ORIGIN}/api/gemini`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- 공통 AI 통신 도우미 ---
const AI_FETCH_TIMEOUT_MS = 90_000;

/** 다음 모델로 넘어가도 소용없는 오류(키·PIN·서버 미설정 등) — 즉시 중단 */
class FatalAiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FatalAiError';
  }
}

/** 모든 AI 요청에 90초 시간 제한을 건다. (응답 본문 읽기까지 같은 신호로 묶임) */
async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = AI_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    clearTimeout(timer);
    if (controller.signal.aborted) {
      throw new Error('AI 응답이 90초 넘게 오지 않았어요. 잠시 뒤 다시 해 주세요.');
    }
    throw new Error('인터넷 연결이 안 됐어요. 연결을 확인하고 다시 해 주세요.', {
      cause: error,
    });
  }
}

/** 본문 읽기 중 시간 초과(AbortError)도 쉬운 말로 바꾼다 */
async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('AI 응답이 90초 넘게 오지 않았어요. 잠시 뒤 다시 해 주세요.');
    }
    throw new Error('AI 응답을 읽지 못했어요. 다시 해 주세요.');
  }
}

interface GeminiErrorInfo {
  message: string;
  code: string;
  reasons: string[];
}

function extractGeminiErrorInfo(errBody: string): GeminiErrorInfo {
  const info: GeminiErrorInfo = { message: '', code: '', reasons: [] };
  if (!errBody) return info;
  try {
    const parsed = JSON.parse(errBody) as {
      error?: {
        message?: string;
        code?: string | number;
        status?: string;
        details?: Array<{ reason?: string }>;
      };
    };
    const err = parsed.error;
    if (err) {
      info.message = typeof err.message === 'string' ? err.message : '';
      info.code = typeof err.code === 'string' ? err.code : err.status ?? '';
      if (Array.isArray(err.details)) {
        info.reasons = err.details
          .map((d) => (d && typeof d.reason === 'string' ? d.reason : ''))
          .filter(Boolean);
      }
      return info;
    }
  } catch {
    // JSON 이 아닌 오류 본문
  }
  info.message = errBody.slice(0, 180);
  return info;
}

/** 실패 응답을 사용자용 문구 + 즉시 중단 여부로 바꾼다 */
function describeGeminiFailure(
  model: string,
  status: number,
  info: GeminiErrorInfo,
  isProxy: boolean
): { message: string; fatal: boolean } {
  const detail = info.message;
  const lower = detail.toLowerCase();

  if (isProxy && info.code === 'NOT_CONFIGURED') {
    return { message: '가족 서버 준비가 덜 됐어요. 관리자에게 알려 주세요.', fatal: true };
  }
  if (isProxy && status === 401) {
    return {
      message: '가족 비밀번호(PIN)가 맞지 않아요. 설정에서 다시 확인해 주세요.',
      fatal: true,
    };
  }
  if (isProxy && info.code === 'TOO_MANY_PIN_FAILURES') {
    return {
      message: detail || '비밀번호를 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요.',
      fatal: true,
    };
  }
  if (isProxy && info.code === 'MODEL_NOT_ALLOWED') {
    return { message: `가족 서버에서는 '${model}' 모델을 쓸 수 없어요.`, fatal: false };
  }
  if (
    info.reasons.includes('API_KEY_INVALID') ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid')
  ) {
    return {
      message: isProxy
        ? '가족 서버의 AI 키가 맞지 않아요. 관리자에게 알려 주세요.'
        : 'Gemini API 키가 맞지 않아요. 설정에서 키를 확인해 주세요.',
      fatal: true,
    };
  }
  if (status === 401 || status === 403) {
    return {
      message: isProxy
        ? '가족 서버의 AI 키에 권한이 없어요. 관리자에게 알려 주세요.'
        : 'Gemini API 키가 맞지 않거나 권한이 없어요. 설정에서 키를 확인해 주세요.',
      fatal: true,
    };
  }
  if (
    lower.includes('billed') ||
    lower.includes('billing') ||
    lower.includes('free_tier') ||
    lower.includes('free tier') ||
    /limit:\s*0\b/.test(lower)
  ) {
    return {
      message: `무료 키로는 '${model}'을(를) 쓸 수 없어요.`,
      fatal: false,
    };
  }
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return {
      message: `잠시 사용량 한도에 닿았어요 (${model}). 1분쯤 뒤 다시 해 주세요.`,
      fatal: false,
    };
  }
  if (status === 503 || status === 500 || status === 502 || status === 504) {
    return {
      message: `AI 서버가 지금 붐벼요 (${model}, 오류 번호 ${status}). 잠시 뒤 다시 해 주세요.`,
      fatal: false,
    };
  }
  if (status === 404 || lower.includes('not found') || lower.includes('not supported')) {
    return {
      message: `지금 키로는 '${model}' 모델을 쓸 수 없어요. 설정에서 [연결 테스트] 후 목록에 있는 모델을 골라 주세요.`,
      fatal: false,
    };
  }
  return {
    message: `연결이 안 됐어요(오류 번호 ${status}, ${model})${detail ? `: ${detail.slice(0, 160)}` : ''}`,
    fatal: false,
  };
}

/** 첫 오류(진짜 원인)가 마지막 예비 모델 오류에 가려지지 않게 함께 보여 준다 */
function combineErrors(first: Error | null, last: Error | null, fallback: string): Error {
  if (!first && !last) return new Error(fallback);
  if (!first || !last || first === last || first.message === last.message) {
    return (first ?? last) as Error;
  }
  return new Error(`${first.message} (예비 모델로도 안 됐어요: ${last.message})`);
}

async function performGeminiFetch(params: {
  action: 'models' | 'generateContent' | 'predict';
  model?: string;
  payload?: unknown;
  settings: AuthorSettings;
}): Promise<Response> {
  const { action, model, payload, settings } = params;

  if (settings.geminiUseFamilyProxy) {
    const pin = settings.familyPin.trim();
    if (!pin) {
      throw new FatalAiError(
        '가족 공용 모드가 켜져 있어요. 설정에서 가족 비밀번호(PIN)를 넣어 주세요.'
      );
    }
    const proxyUrl = resolveFamilyProxyUrl(settings);
    return fetchWithTimeout(proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Family-Pin': pin,
      },
      body: JSON.stringify({ action, model, payload }),
    });
  }

  const apiKey = settings.geminiApiKey.trim();
  if (!apiKey) {
    throw new FatalAiError(
      'Gemini API 키가 없어요. 설정에서 키를 넣거나 가족 공용 모드(PIN) / 데모 모드를 써 주세요.'
    );
  }

  if (action === 'models') {
    return fetchWithTimeout('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
      headers: { 'x-goog-api-key': apiKey },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model ?? ''
  )}:${action}`;

  return fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(payload ?? {}),
  });
}

/** 2.5 계열은 생각 예산을 낮게, 3 계열은 thinkingLevel 'low' — 생각 토큰이 본문(JSON)을 잘라먹지 않게 */
function buildThinkingConfig(model: string): Record<string, unknown> | undefined {
  const m = model.toLowerCase();
  if (m.startsWith('gemini-3')) {
    return { thinkingLevel: 'low' };
  }
  if (m.startsWith('gemini-2.5')) {
    return m.includes('pro') ? { thinkingBudget: 128 } : { thinkingBudget: 0 };
  }
  return undefined;
}

function maxOutputTokensFor(model: string): number {
  const m = model.toLowerCase();
  // 2.0 / 1.x 세대는 출력 한도가 8192
  if (m.startsWith('gemini-2.0') || m.startsWith('gemini-1.')) return 8192;
  return 16384;
}

async function callGeminiText(
  prompt: string,
  settings: AuthorSettings,
  jsonMode: boolean
): Promise<string> {
  const candidateModels = buildGeminiCandidateModels(
    settings.geminiTextModel,
    GEMINI_TEXT_FALLBACKS
  );

  let firstError: Error | null = null;
  let lastError: Error | null = null;
  const recordError = (err: Error) => {
    if (!firstError) firstError = err;
    lastError = err;
  };

  for (const model of candidateModels) {
    // 400(요청 형식 문제)일 때만 JSON 모드·thinking 설정을 빼고 같은 모델로 한 번 더
    let simpleMode = false;
    let rateRetried = false;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const generationConfig: Record<string, unknown> = {
        temperature: 0.85,
        maxOutputTokens: maxOutputTokensFor(model),
      };
      if (!simpleMode) {
        if (jsonMode) generationConfig.responseMimeType = 'application/json';
        const thinkingConfig = buildThinkingConfig(model);
        if (thinkingConfig) generationConfig.thinkingConfig = thinkingConfig;
      }

      const payload = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig,
      };

      let response: Response;
      try {
        response = await performGeminiFetch({
          action: 'generateContent',
          model,
          payload,
          settings,
        });
      } catch (error) {
        if (error instanceof FatalAiError) throw error;
        recordError(error instanceof Error ? error : new Error('AI 연결 중 문제가 생겼어요.'));
        break; // 시간 초과·네트워크 오류 → 다음 모델
      }

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        const info = extractGeminiErrorInfo(errBody);
        const { message, fatal } = describeGeminiFailure(
          model,
          response.status,
          info,
          settings.geminiUseFamilyProxy
        );
        if (fatal) throw new FatalAiError(message);

        // 일시적 429 한도 초과 시 1.8초 후 1회 재시도
        if (response.status === 429 && !rateRetried) {
          rateRetried = true;
          await sleep(1800);
          continue;
        }
        // 400(키 문제 제외)은 JSON 모드 없이 한 번 더
        if (response.status === 400 && !simpleMode && info.code !== 'MODEL_NOT_ALLOWED') {
          simpleMode = true;
          continue;
        }
        recordError(new Error(message));
        break; // 404·500·503 등 → 다음 모델
      }

      let data: {
        candidates?: Array<{
          finishReason?: string;
          content?: {
            parts?: Array<{ text?: string; thought?: boolean }>;
          };
        }>;
      };
      try {
        data = await readJson(response);
      } catch (error) {
        recordError(error instanceof Error ? error : new Error('AI 응답을 읽지 못했어요.'));
        break;
      }

      // Gemini 2.5/3 Thinking 모델의 내부 추론(thought: true) 파트를 제외하고 본문만 추출
      const candidate = data.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      const text = parts
        .filter((p) => p.thought !== true && typeof p.text === 'string')
        .map((p) => p.text ?? '')
        .join('')
        .trim();

      if (candidate?.finishReason === 'MAX_TOKENS') {
        recordError(new Error(`AI(${model})의 답이 너무 길어 중간에 잘렸어요.`));
        break;
      }
      if (!text) {
        recordError(new Error(`AI(${model})가 빈 답을 보냈어요.`));
        break;
      }
      if (jsonMode) {
        try {
          parseJsonSafely<unknown>(text);
        } catch {
          recordError(new Error(`AI(${model})의 답을 해석하지 못했어요.`));
          break;
        }
      }
      return text;
    }
  }

  throw combineErrors(firstError, lastError, 'AI 모델을 모두 불러 보았지만 답을 받지 못했어요.');
}

async function callOpenAiText(
  systemPrompt: string,
  userPrompt: string,
  settings: AuthorSettings,
  jsonMode: boolean
): Promise<string> {
  const apiKey = settings.openaiApiKey.trim();
  if (!apiKey) {
    throw new Error('OpenAI API 키가 설정되어 있지 않습니다. 설정에서 키를 입력하거나 데모 모드를 이용해 주세요.');
  }

  const body: Record<string, unknown> = {
    model: settings.openaiTextModel.trim() || 'gpt-4o-mini',
    temperature: 0.85,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const response = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    if (response.status === 401) {
      throw new Error('OpenAI API 키가 맞지 않아요. 설정에서 키를 확인해 주세요.');
    }
    throw new Error(
      `연결이 안 됐어요(오류 번호 ${response.status})${
        errBody ? `: ${errBody.slice(0, 180)}` : ''
      }`
    );
  }

  const data = await readJson<{
    choices?: Array<{ message?: { content?: string } }>;
  }>(response);

  const content = data.choices?.[0]?.message?.content?.trim() ?? '';
  if (!content) {
    throw new Error('OpenAI 응답이 비어 있습니다.');
  }
  return content;
}

// --- Demo Story Generator ---
function buildFallbackCharacter(topic: string): CharacterCard {
  const lower = topic.toLowerCase();
  if (lower.includes('여우') || lower.includes('숲')) {
    return {
      id: 'demo-char-fox',
      name: '보리',
      role: '호기심 많은 아기 여우',
      ageOrSpecies: '아기 붉은 여우',
      personality: ['다정함', '엉뚱함'],
      flaw: '마음이 급해 자주 발을 헛디딤',
      desire: '숲속 친구들에게 따뜻한 빛을 전하고 싶음',
      catchphrase: '살금살금, 반짝이는 게 어디 숨었지?',
      visualTraitsKo: '노란 스카프를 두른 폭신한 주황빛 꼬리의 아기 여우',
      visualTraitsEn: 'a cute little orange fox wearing a soft yellow scarf with a fluffy tail',
      createdAt: new Date().toISOString(),
    };
  }
  if (lower.includes('바다') || lower.includes('별') || lower.includes('달')) {
    return {
      id: 'demo-char-rabbit',
      name: '달콩이',
      role: '별빛을 모으는 아기 토끼',
      ageOrSpecies: '흰 아기 토끼',
      personality: ['섬세함', '용감함'],
      flaw: '작은 소리에도 귀를 쫑긋하며 망설임',
      desire: '잠들지 못한 친구에게 포근한 꿈을 선물하고 싶음',
      catchphrase: '콩닥콩닥, 오늘 밤은 어떤 별이 내려올까?',
      visualTraitsKo: '하늘색 조끼를 입고 작은 유리 랜턴을 든 흰 아기 토끼',
      visualTraitsEn: 'a gentle white baby rabbit wearing a sky-blue vest carrying a tiny glowing lantern',
      createdAt: new Date().toISOString(),
    };
  }
  return {
    id: 'demo-char-child',
    name: '하늘이',
    role: '마음 소리를 듣는 꼬마 탐험가',
    ageOrSpecies: '7살 아이',
    personality: ['따뜻함', '호기심'],
    flaw: '혼자 해내려다 가끔 어깨가 움츠러듦',
    desire: '세상의 작은 반짝임을 모두와 나누고 싶음',
    catchphrase: '괜찮아, 우리 한 걸음씩 가 보자!',
    visualTraitsKo: '베이지색 망토와 작은 가방을 멘 따뜻한 눈빛의 아이',
    visualTraitsEn: 'a warm-eyed little child wearing a beige cloak and carrying a small satchel',
    createdAt: new Date().toISOString(),
  };
}

function buildFallbackWorld(topic: string, mood: string): WorldCard {
  const isNight = /밤|달|별|꿈|자장/.test(topic + mood);
  const isSea = /바다|파도|물결|섬/.test(topic + mood);
  if (isSea) {
    return {
      id: 'demo-world-sea',
      name: '조개껍데기 등대 마을',
      seasonOrTime: '잔잔한 여름 초저녁',
      visualCue: '분홍빛 노을이 녹아든 에메랄드 물결과 작은 등대 불빛',
      soundCue: '찰랑찰랑 파도가 조약돌을 쓰다듬는 소리',
      scentCue: '짭조름한 바닷바람과 구운 모카빵 향기',
      magicRule: '진심을 담아 소원을 속삭이면 물결 위에 별빛 징검다리가 뜬다',
      colorPalette: ['#A6D1E6', '#FFF2D6', '#7EC4CF', '#5B8FB3'],
      description: '바다와 별빛이 만나는 포근한 해변 마을',
      createdAt: new Date().toISOString(),
    };
  }
  if (isNight) {
    return {
      id: 'demo-world-night',
      name: '달빛 이불 별숲',
      seasonOrTime: '별빛이 내려앉는 고요한 밤',
      visualCue: '남색 하늘 아래 반짝이는 별가루와 노란 창문 불빛',
      soundCue: '사각사각 나뭇잎 사이로 속삭이는 바람 소리',
      scentCue: '달콤한 캐모마일 차와 풀내음',
      magicRule: '누군가를 꼭 안아 주면 주머니 속 작은 별 하나가 환하게 켜진다',
      colorPalette: ['#24355B', '#5B6C99', '#FFE194', '#38615A'],
      description: '밤이 되면 나뭇가지마다 등불 열매가 열리는 다정한 숲',
      createdAt: new Date().toISOString(),
    };
  }
  return {
    id: 'demo-world-forest',
    name: '민들레 언덕과 구름 공방',
    seasonOrTime: '햇살이 보드라운 봄날 오후',
    visualCue: '몽실몽실 떠다니는 구름과 알록달록 들꽃이 핀 언덕',
    soundCue: '살랑살랑 풀잎 스치는 소리와 먼 종소리',
    scentCue: '갓 구운 버터 쿠키와 산뜻한 들꽃 향기',
    magicRule: '서로의 마음을 두드리면 구름 한 조각이 내려와 푹신한 다리가 되어 준다',
    colorPalette: ['#B9E2F5', '#FFF6E8', '#A7CEB8', '#7AB496'],
    description: '작은 마음들이 모여 따뜻한 기적을 만드는 포근한 언덕',
    createdAt: new Date().toISOString(),
  };
}

function adaptTextForAge(sentences: string[], ageGroup: AgeGroup): string {
  if (ageGroup === 'toddler') {
    return sentences
      .slice(0, 3)
      .map((s) => (s.length > 23 ? s.replace(/,\s*/g, '.\n') : s))
      .join(' ');
  }
  return sentences.join(' ');
}

function generateDemoStory(
  input: StoryGenerationInput
): StoryBook {
  const mainChar = input.selectedCharacters[0] ?? buildFallbackCharacter(input.topic);
  const sideChar = input.selectedCharacters[1];
  const world = input.selectedWorlds[0] ?? buildFallbackWorld(input.topic, input.mood);
  const pageCount = Math.min(10, Math.max(4, input.pageCount || 6));
  const styleInfo = ART_STYLE_PROMPTS[input.artStyle];

  const characterBiblePrompt = [
    mainChar.visualTraitsEn,
    sideChar ? `accompanied by ${sideChar.visualTraitsEn}` : '',
    `set in ${world.name}, ${styleInfo.en}`,
  ]
    .filter(Boolean)
    .join(', ');

  const topicClean = input.topic.trim() || '작은 별을 찾아 떠난 다정한 하루';
  const moralClean = input.moral.trim() || '서로를 아끼는 마음이 가장 큰 용기가 된다';
  const moodClean = input.mood.trim() || '따뜻하고 포근한';

  const seriesOrder = input.previousBook
    ? (input.previousBook.seriesOrder ?? 1) + 1
    : undefined;
  const seriesName = input.previousBook
    ? input.previousBook.seriesName || `${mainChar.name}의 별숲 이야기`
    : undefined;

  const title = input.previousBook
    ? `${mainChar.name}의 두 번째 이야기: ${topicClean}`
    : `${mainChar.name}와 ${topicClean}`;
  const subtitle = `${world.name}에서 피어난 ${moodClean} 그림책`;

  const companionText = sideChar ? `친구 ${sideChar.name}도` : '작은 바람도';
  const prevRecall = input.previousBook
    ? `지난번 '${input.previousBook.title}'에서 만났던 따뜻한 기억을 품은 채,`
    : `${world.seasonOrTime},`;

  // 기승전결 핵심 장면 풀 (pageCount에 맞춰 유동적으로 배분)
  const beatBuilders: Array<() => Omit<StoryPage, 'id' | 'pageNumber' | 'imageUrl' | 'illustrationStyle'>> = [
    // 1. 도입 (세계관과 주인공, 전편 연결)
    () => ({
      text: adaptTextForAge(
        [
          `${prevRecall} ${world.name}에 포근한 하루가 열렸어요.`,
          `${mainChar.visualTraitsKo} ${mainChar.name}가 사뿐사뿐 걸어 나왔지요.`,
          `"${mainChar.catchphrase}"`,
        ],
        input.ageGroup
      ),
      sceneDescription: `${world.visualCue} 속에서 ${mainChar.name}가 희망찬 눈빛으로 모험을 시작하는 장면`,
      imagePrompt: `${characterBiblePrompt}, wide establishing shot, ${world.visualCue}, gentle morning or starlit atmosphere`,
      narrationNote: '첫 문장은 천천히 세계관을 펼치듯 읽고, 대사는 캐릭터의 목소리 톤으로 발랄하게 살려 주세요.',
    }),
    // 2. 발단 (사건/결핍/궁금증)
    () => ({
      text: adaptTextForAge(
        [
          `그런데 그날은 '${topicClean}' 일로 마음 한쪽이 자꾸 두근두근했어요.`,
          `${mainChar.name}는 ${mainChar.flaw} 때문에 조금 망설였지만, 꼭 해내고 싶었지요.`,
          `${companionText} 가만히 귀를 기울이며 발걸음을 맞추어 주었어요.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `${mainChar.name}가 반짝이는 단서를 발견하고 고민에 빠진 모습`,
      imagePrompt: `${characterBiblePrompt}, curious expression, discovering a glowing clue along a cozy path with flowers and soft clouds`,
      narrationNote: "'두근두근' 부분은 심장 박동처럼 약간 리듬을 실어 속삭이듯 읽어 주세요.",
    }),
    // 3. 전개 1 (여정과 감각 묘사)
    () => ({
      text: adaptTextForAge(
        [
          `한 걸음, 한 걸음. 숲길 너머에서 ${world.soundCue}가 들려왔어요.`,
          `어디선가 ${world.scentCue}도 솔솔 풍겨와 코끝이 간질간질했지요.`,
          `"우리 저 등불 있는 곳까지 가 볼까?" ${mainChar.name}가 생긋 웃었어요.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `${world.name}의 아름다운 풍경 속을 걸으며 작은 등불을 따라가는 장면`,
      imagePrompt: `${characterBiblePrompt}, walking through a magical forest and meadow with warm glowing lanterns and fireflies`,
      narrationNote: '걸음걸이를 표현할 때 한 글자씩 또박또박 끊어 읽으면 걷는 느낌이 살아나요.',
    }),
    // 4. 위기/고비 (약점과 마주함)
    () => ({
      text: adaptTextForAge(
        [
          `그때 갑자기 구름 그림자가 내려앉아 앞길이 깜깜해졌어요.`,
          `콩닥콩닥, ${mainChar.name}의 두 손이 자꾸만 땀이 나고 발걸음이 멈추었지요.`,
          `"혹시 내가 못 해내면 어쩌지?" 작은 한숨이 퐁 하고 새어 나왔어요.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `어두워진 하늘 아래 잠시 멈춰 서서 망설이는 ${mainChar.name}의 클로즈업`,
      imagePrompt: `${characterBiblePrompt}, twilight night sky with soft mist, worried little hero holding a dim lantern, emotional mood`,
      narrationNote: '목소리를 조금 낮추고 속도를 늦춰 긴장감과 마음을 표현해 주세요.',
    }),
    // 5. 절정 (마법 규칙과 용기)
    () => ({
      text: adaptTextForAge(
        [
          `바로 그 순간, ‘${world.magicRule}’라는 비밀이 반짝 떠올랐어요!`,
          `${mainChar.name}는 용기를 내어 따뜻한 마음을 꾹 모아 건넸지요.`,
          `그러자 반짝반짝! 어둠 사이로 환한 빛이 몽실몽실 피어올랐어요.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `마법 규칙이 발현되어 사방으로 황금빛 별가루와 무지개 빛이 번지는 절정 장면`,
      imagePrompt: `${characterBiblePrompt}, magical climax, golden stars and warm glowing light bursting around the hero under moonlit clouds`,
      narrationNote: "'반짝반짝!'에서는 밝고 환한 톤으로, '몽실몽실'은 부드럽게 감싸듯 낭독해 주세요.",
    }),
    // 6. 결말 (교훈과 여운)
    () => ({
      text: adaptTextForAge(
        [
          `${mainChar.name}는 비로소 깨달았어요. ‘${moralClean}’이라는 따뜻한 마음을요.`,
          `${world.name}의 집 창문마다 노란 불빛이 토닥토닥 켜졌지요.`,
          `오늘 밤도 모두의 마음속에 작고 따뜻한 별 하나가 반짝반짝 빛납니다.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `따뜻한 불빛이 켜진 오두막 앞에서 미소 짓는 ${mainChar.name}와 밤하늘의 별`,
      imagePrompt: `${characterBiblePrompt}, cozy cottage with warm glowing windows under a starry night sky, peaceful happy ending`,
      narrationNote: '마지막 문장은 자장가처럼 한층 천천히, 여운이 남도록 다정하게 마무리해 주세요.',
    }),
  ];

  // 추가 페이지가 필요할 때 서로 다른 중간 전개 장면 삽입
  const extraMiddleBeats = [
    () => ({
      text: adaptTextForAge(
        [
          `길 모퉁이를 돌자 몽실몽실 구름 조각과 작은 들꽃들이 고개를 까딱이며 인사를 건넸어요.`,
          `"안녕! 너희도 반짝이는 이야기를 찾고 있니?"`,
          `${mainChar.name}는 반가운 마음에 두 발을 통통 구르며 고개를 끄덕였답니다.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `${world.name}의 들꽃 친구들과 반갑게 인사를 나누는 다정한 장면`,
      imagePrompt: `${characterBiblePrompt}, gentle encounter with woodland flowers and drifting clouds, warm storybook composition`,
      narrationNote: '대화문은 인물이 바로 옆에서 말하는 듯 생생하게 띄어 읽어 주세요.',
    }),
    () => ({
      text: adaptTextForAge(
        [
          `잠시 뒤, 작은 개울가 위를 징검다리가 올망졸망 이어 주고 있었어요.`,
          `퐁당퐁당! 물방울이 튈 때마다 무지개 빛깔이 사방으로 번졌지요.`,
          `${mainChar.name}는 조심조심 한 발 내딛으며 마음속 소원을 꼭 쥐었어요.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `반짝이는 개울가 징검다리를 조심조심 건너는 ${mainChar.name}의 모습`,
      imagePrompt: `${characterBiblePrompt}, stepping across glowing stepping stones over a gentle sparkling brook with tiny rainbow ripples`,
      narrationNote: "'퐁당퐁당'과 '조심조심'의 리듬을 살려 살며시 읽으면 재미가 배가 돼요.",
    }),
    () => ({
      text: adaptTextForAge(
        [
          `바람이 살랑 불어와 나뭇잎 편지 한 장을 발끝에 내려놓았어요.`,
          `편지에는 "조금 느려도 괜찮아, 네 마음의 속도로 가 보자!"라고 적혀 있었지요.`,
          `${mainChar.name}의 두 뺨에 햇살처럼 포근한 미소가 번졌습니다.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `바람에 날아온 나뭇잎 편지를 두 손에 들고 환하게 웃는 ${mainChar.name}`,
      imagePrompt: `${characterBiblePrompt}, holding a glowing golden autumn leaf note in gentle breeze, warm heartwarming smile`,
      narrationNote: '편지 글귀는 다정한 어른이 토닥여 주듯 따뜻하게 읽어 주세요.',
    }),
    () => ({
      text: adaptTextForAge(
        [
          `언덕 꼭대기에 올라서자 멀리서 반짝이는 작은 불빛들이 손짓했어요.`,
          `"와, 저기 우리가 찾던 비밀의 불빛이 보이기 시작했어!"`,
          `${companionText} 신이 나서 폴짝폴짝 뛰어오르며 응원해 주었지요.`,
        ],
        input.ageGroup
      ),
      sceneDescription: `언덕 위에서 멀리 반짝이는 불빛을 바라보며 기대감에 부푼 장면`,
      imagePrompt: `${characterBiblePrompt}, standing on a grassy hilltop gazing at warm distant lights in the valley`,
      narrationNote: '기대감이 솟아오르듯 마지막 문장에서 목소리를 살짝 높여 보세요.',
    }),
  ];

  const extraMiddleBeat = (index: number) =>
    extraMiddleBeats[index % extraMiddleBeats.length]();

  const selectedBeats: Array<ReturnType<(typeof beatBuilders)[number]>> = [];
  if (pageCount <= 6) {
    // 4~5페이지일 때는 핵심 기승전결 위주로 선별
    const indices =
      pageCount === 4
        ? [0, 1, 4, 5]
        : pageCount === 5
          ? [0, 1, 3, 4, 5]
          : [0, 1, 2, 3, 4, 5];
    for (const idx of indices) {
      selectedBeats.push(beatBuilders[idx]());
    }
  } else {
    selectedBeats.push(beatBuilders[0](), beatBuilders[1](), beatBuilders[2]());
    const extrasNeeded = pageCount - 6;
    for (let i = 0; i < extrasNeeded; i += 1) {
      selectedBeats.push(extraMiddleBeat(i + 4));
    }
    selectedBeats.push(beatBuilders[3](), beatBuilders[4](), beatBuilders[5]());
  }

  const now = new Date().toISOString();
  const pages: StoryPage[] = selectedBeats.map((beat, idx) => {
    const pageNumber = idx + 1;
    const imageUrl = generateDemoIllustration({
      prompt: `${beat.sceneDescription} ${beat.imagePrompt}`,
      style: input.artStyle,
      seedText: `${title}-page-${pageNumber}-${mainChar.name}`,
      palette: world.colorPalette,
    });
    return {
      id: createId(`page-${pageNumber}`),
      pageNumber,
      text: beat.text,
      sceneDescription: beat.sceneDescription,
      imagePrompt: beat.imagePrompt,
      imageUrl,
      narrationNote: beat.narrationNote,
      illustrationStyle: input.artStyle,
    };
  });

  return {
    id: createId('book'),
    title,
    subtitle,
    authorName: input.authorName.trim() || '별숲 작가',
    ageGroup: input.ageGroup,
    artStyle: input.artStyle,
    theme: topicClean,
    moral: moralClean,
    seriesName,
    seriesOrder,
    characterIds: input.selectedCharacters.map((c) => c.id),
    worldIds: input.selectedWorlds.map((w) => w.id),
    characterBiblePrompt,
    coverImageUrl: pages[0]?.imageUrl,
    dedication: `사랑하는 아이와 함께 읽는 오늘 밤을 위하여 — ${input.authorName || '별숲 작가'}`,
    pages,
    createdAt: now,
    updatedAt: now,
  };
}

interface RawAiPage {
  pageNumber?: number;
  text?: string;
  sceneDescription?: string;
  imagePrompt?: string;
  narrationNote?: string;
}

interface RawAiStory {
  title?: string;
  subtitle?: string;
  characterBiblePrompt?: string;
  dedication?: string;
  pages?: RawAiPage[];
}

function buildStoryPrompt(input: StoryGenerationInput): string {
  const ageInfo = getAgeGuideline(input.ageGroup);
  const styleInfo = ART_STYLE_PROMPTS[input.artStyle];
  const charactersText =
    input.selectedCharacters.length > 0
      ? input.selectedCharacters
          .map(
            (c) =>
              `- 이름: ${c.name} (${c.ageOrSpecies}, 역할: ${c.role}), 성격: ${c.personality.join(', ')}, 약점: ${c.flaw}, 바람: ${c.desire}, 말버릇: "${c.catchphrase}", 외형(영문): ${c.visualTraitsEn}`
          )
          .join('\n')
      : '- 선택된 캐릭터 없음 (주제에 어울리는 사랑스러운 주인공을 새로 만들어 주세요)';

  const worldsText =
    input.selectedWorlds.length > 0
      ? input.selectedWorlds
          .map(
            (w) =>
              `- 세계명: ${w.name} (${w.seasonOrTime}), 시각: ${w.visualCue}, 소리: ${w.soundCue}, 향기: ${w.scentCue}, 마법 규칙: ${w.magicRule}`
          )
          .join('\n')
      : '- 선택된 세계관 없음 (분위기에 맞는 따뜻한 동화 공간을 설정해 주세요)';

  const prevBookText = input.previousBook
    ? `이전 시리즈 작품: "${input.previousBook.title}" (주제: ${input.previousBook.theme}, 교훈: ${input.previousBook.moral}). 1페이지에서 전편과의 자연스러운 연결감을 살려 주세요.`
    : '신규 단편 또는 시리즈 1편입니다.';

  return `당신은 대한민국 최고의 아동문학 그림책 작가이자 구연동화 전문가입니다.
아래 조건을 모두 반영해 정확히 ${input.pageCount}페이지 분량의 그림책을 JSON 형식으로 창작하세요.

[창작 조건]
- 주제/소재: ${input.topic}
- 대상 연령: ${ageInfo.label} (${ageInfo.guide})
- 분위기: ${input.mood}
- 교훈/메시지: ${input.moral}
- 화풍: ${styleInfo.ko} (${styleInfo.en})
- 작가명: ${input.authorName}
- ${prevBookText}

[등장인물]
${charactersText}

[세계관]
${worldsText}

[집필 원칙 - 반드시 지킬 것]
- 쪽당 문장 수: ${ageInfo.sentencesPerPage} (영유아 1~2, 유아 2~4, 초등 저학년 4~6문장 기준).
- 문체는 '~했어요', '~이에요' 같은 해요체로 처음부터 끝까지 통일하세요.
- 교훈은 문장으로 말하지 말고 주인공의 선택과 행동으로만 보여 주세요. '~을 깨달았어요', '착한 어린이', '~해야 해요' 같은 설교 문장은 쓰지 마세요.
- 주인공이 어른이나 마법의 도움에 기대지 않고 스스로 생각하고 행동해 문제를 해결하게 하세요.
- 무섭거나 폭력적인 장면은 대상 연령에 맞게 부드럽게 다루고, 다치거나 겁주는 묘사는 피하세요.
- 마지막 쪽을 뺀 모든 쪽은 끝 문장이 다음 장을 넘기고 싶게 궁금증을 남기세요(질문, 작은 소리, 무언가 보이기 시작함 등). 마지막 쪽은 포근하게 닫으세요.
- narrationNote(구연 팁)에는 다음 네 가지를 모두 넣으세요: ① 인물별 목소리(높낮이·빠르기, 예: "토끼는 높고 빠르게"), ② 쉼 위치를 본문 구절과 함께 ∨ 기호로 표시(예: "그때∨ 바스락!"), ③ 힘주어 읽을 낱말 1~2개, ④ 읽으며 할 수 있는 몸짓 하나.

[반환 JSON 스키마 - 반드시 아래 키만 포함한 순수 JSON 객체 반환]
{
  "title": "동화책 제목 (한국어)",
  "subtitle": "따뜻한 부제 (한국어)",
  "characterBiblePrompt": "All illustrations character consistency prompt in English describing hero appearance, outfit, colors, and art style",
  "dedication": "짧고 따뜻한 헌사 (한국어)",
  "pages": [
    {
      "pageNumber": 1,
      "text": "아이에게 소리 내어 읽어 줄 한국어 본문 (대상 연령 길이 엄수, 의성어·의태어/대화문 자연스럽게 포함)",
      "sceneDescription": "이 페이지 삽화에 대한 한국어 장면 설명",
      "imagePrompt": "Detailed English illustration prompt for this page matching the characterBiblePrompt and art style",
      "narrationNote": "부모/선생님을 위한 구연 팁 (한국어): 인물별 목소리(높낮이·빠르기) / 쉼 위치(∨) / 강조 낱말 / 몸짓 하나"
    }
  ]
}`;
}

export async function generateFullStory(
  input: StoryGenerationInput,
  settings: AuthorSettings
): Promise<StoryBook> {
  if (settings.provider === 'demo') {
    return generateDemoStory(input);
  }

  const prompt = buildStoryPrompt(input);
  const rawResponse =
    settings.provider === 'gemini'
      ? await callGeminiText(prompt, settings, true)
      : await callOpenAiText(
          '당신은 따뜻한 한국어 그림책을 집필하는 아동문학 작가입니다. 반드시 유효한 JSON 객체만 출력하세요.',
          prompt,
          settings,
          true
        );

  const parsed = parseJsonSafely<RawAiStory>(rawResponse);
  if (!Array.isArray(parsed.pages) || parsed.pages.length === 0) {
    throw new Error('AI가 동화 페이지 목록을 생성하지 못했습니다. 다시 시도해 주세요.');
  }

  const now = new Date().toISOString();
  const title = parsed.title?.trim() || `${input.topic} 이야기`;
  const characterBiblePrompt =
    parsed.characterBiblePrompt?.trim() ||
    `${ART_STYLE_PROMPTS[input.artStyle].en}, consistent storybook character design`;

  const palette = input.selectedWorlds[0]?.colorPalette;

  const pages: StoryPage[] = parsed.pages.map((p, index) => {
    const pageNumber = typeof p.pageNumber === 'number' ? p.pageNumber : index + 1;
    const sceneDescription = p.sceneDescription?.trim() || `${title}의 ${pageNumber}번째 장면`;
    const imagePrompt =
      p.imagePrompt?.trim() || `${characterBiblePrompt}, scene ${pageNumber}`;

    return {
      id: createId(`page-${pageNumber}`),
      pageNumber,
      text: p.text?.trim() || '',
      sceneDescription,
      imagePrompt,
      isSketch: true,
      imageUrl: generateDemoIllustration({
        prompt: `${sceneDescription} ${imagePrompt}`,
        style: input.artStyle,
        seedText: `${title}-${pageNumber}`,
        palette,
      }),
      narrationNote:
        p.narrationNote?.trim() ||
        '아이와 눈을 맞추며 천천히 리듬을 살려 읽어 주세요.',
      illustrationStyle: input.artStyle,
    };
  });

  const seriesOrder = input.previousBook
    ? (input.previousBook.seriesOrder ?? 1) + 1
    : undefined;
  const seriesName = input.previousBook
    ? input.previousBook.seriesName || input.previousBook.title
    : undefined;

  return {
    id: createId('book'),
    title,
    subtitle: parsed.subtitle?.trim() || `${input.mood} 감성의 그림책`,
    authorName: input.authorName.trim() || settings.authorName || '별숲 작가',
    ageGroup: input.ageGroup,
    artStyle: input.artStyle,
    theme: input.topic,
    moral: input.moral,
    seriesName,
    seriesOrder,
    characterIds: input.selectedCharacters.map((c) => c.id),
    worldIds: input.selectedWorlds.map((w) => w.id),
    characterBiblePrompt,
    coverImageUrl: pages[0]?.imageUrl,
    dedication: parsed.dedication?.trim(),
    pages,
    createdAt: now,
    updatedAt: now,
  };
}

// --- Illustration Generation ---
async function callGeminiImageModel(
  model: string,
  prompt: string,
  settings: AuthorSettings
): Promise<string> {
  const isImagen = model.toLowerCase().includes('imagen');

  if (isImagen) {
    const response = await performGeminiFetch({
      action: 'predict',
      model,
      payload: {
        instances: [{ prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: '4:3',
        },
      },
      settings,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const { message, fatal } = describeGeminiFailure(
        model,
        response.status,
        extractGeminiErrorInfo(errText),
        settings.geminiUseFamilyProxy
      );
      throw fatal ? new FatalAiError(message) : new Error(message);
    }

    const data = await readJson<{
      predictions?: Array<{
        bytesBase64Encoded?: string;
        mimeType?: string;
      }>;
    }>(response);

    const prediction = data.predictions?.[0];
    if (!prediction?.bytesBase64Encoded) {
      throw new Error(`Imagen(${model})이 그림을 보내지 않았어요.`);
    }
    const mime = prediction.mimeType || 'image/png';
    return `data:${mime};base64,${prediction.bytesBase64Encoded}`;
  }

  // Gemini 네이티브 이미지 생성 모델 (예: gemini-2.5-flash-image, gemini-3-pro-image-preview)
  const modalityVariants: string[][] = [['IMAGE', 'TEXT'], ['IMAGE']];
  let lastNativeErr: Error | null = null;

  for (const modalities of modalityVariants) {
    const response = await performGeminiFetch({
      action: 'generateContent',
      model,
      payload: {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: modalities,
        },
      },
      settings,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const { message, fatal } = describeGeminiFailure(
        model,
        response.status,
        extractGeminiErrorInfo(errText),
        settings.geminiUseFamilyProxy
      );
      if (fatal) throw new FatalAiError(message);
      lastNativeErr = new Error(message);
      if (response.status === 400 && modalities.length === 2) {
        continue;
      }
      throw lastNativeErr;
    }

    const data = await readJson<{
      candidates?: Array<{
        content?: {
          parts?: Array<{
            thought?: boolean;
            inlineData?: { mimeType?: string; data?: string };
            inline_data?: { mime_type?: string; data?: string };
          }>;
        };
      }>;
    }>(response);

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.thought === true) continue;
      const inline = part.inlineData ?? part.inline_data;
      const base64 = inline?.data;
      if (base64) {
        const mimeType =
          part.inlineData?.mimeType ?? part.inline_data?.mime_type ?? 'image/png';
        return `data:${mimeType};base64,${base64}`;
      }
    }

    lastNativeErr = new Error(`Gemini(${model})가 그림을 보내지 않았어요.`);
    break;
  }

  throw lastNativeErr ?? new Error(`Gemini(${model})로 삽화를 만들지 못했어요.`);
}

async function callOpenAiImage(
  prompt: string,
  settings: AuthorSettings
): Promise<string> {
  const apiKey = settings.openaiApiKey.trim();
  if (!apiKey) {
    throw new Error('OpenAI API 키가 설정되어 있지 않습니다.');
  }

  const model = settings.openaiImageModel.trim() || 'gpt-image-1';
  const isDallE3 = model === 'dall-e-3';

  const body: Record<string, unknown> = {
    model,
    prompt,
    n: 1,
    size: isDallE3 ? '1024x1024' : '1536x1024',
  };

  // gpt-image-1은 response_format 파라미터를 지원하지 않으므로 dall-e-3일 때만 전달
  if (isDallE3) {
    body.response_format = 'b64_json';
  }

  const response = await fetchWithTimeout('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    if (response.status === 401) {
      throw new Error('OpenAI API 키가 맞지 않아요. 설정에서 키를 확인해 주세요.');
    }
    throw new Error(
      `그림을 만들지 못했어요(오류 번호 ${response.status}, ${model})${
        errText ? `: ${errText.slice(0, 180)}` : ''
      }`
    );
  }

  const data = await readJson<{
    data?: Array<{ b64_json?: string; url?: string }>;
  }>(response);

  const first = data.data?.[0];
  if (first?.b64_json) {
    return `data:image/png;base64,${first.b64_json}`;
  }
  if (first?.url) {
    return first.url;
  }
  throw new Error('OpenAI 이미지 생성 응답에 이미지 데이터가 없습니다.');
}

export async function generateIllustration(params: {
  scenePrompt: string;
  characterBible: string;
  style: ArtStyleId;
  settings: AuthorSettings;
  /** 화풍 대신 쓸 설명 (예: 더미북 러프 스케치) */
  styleOverride?: string;
}): Promise<string> {
  const { scenePrompt, characterBible, style, settings, styleOverride } = params;
  const styleDesc = styleOverride?.trim() || ART_STYLE_PROMPTS[style].en;
  const fullPrompt = [
    styleDesc,
    characterBible.trim(),
    scenePrompt.trim(),
    'no text, no words, no watermark, children picture book quality, warm lighting',
  ]
    .filter(Boolean)
    .join(', ');

  if (settings.provider === 'demo') {
    return generateDemoIllustration({
      prompt: scenePrompt,
      style,
      seedText: `${characterBible}|${scenePrompt}`,
    });
  }

  if (settings.provider === 'openai') {
    return callOpenAiImage(fullPrompt, settings);
  }

  // Gemini 멀티모델 폴백 (직접 키 또는 가족 공용 프록시)
  if (!settings.geminiUseFamilyProxy && !settings.geminiApiKey.trim()) {
    throw new Error('Gemini API 키가 설정되어 있지 않습니다.');
  }
  if (settings.geminiUseFamilyProxy && !settings.familyPin.trim()) {
    throw new Error('가족 비밀번호(PIN)가 설정되어 있지 않습니다.');
  }

  const candidateImageModels = buildGeminiCandidateModels(
    settings.geminiImageModel,
    GEMINI_IMAGE_FALLBACKS
  );

  let firstError: Error | null = null;
  let lastError: Error | null = null;
  for (const model of candidateImageModels) {
    try {
      return await callGeminiImageModel(model, fullPrompt, settings);
    } catch (error) {
      if (error instanceof FatalAiError) throw error;
      const errObj = error instanceof Error ? error : new Error('삽화를 만들지 못했어요.');
      if (!firstError) firstError = errObj;
      lastError = errObj;
    }
  }

  const combined = combineErrors(firstError, lastError, '삽화를 만들지 못했어요.');
  if (combined.message.includes('무료 키로는')) {
    throw new Error(
      '그림을 그리지 못했어요. 지금 AI 키는 무료 키라서 그림 AI를 쓸 수 없어요(글은 무료 키로도 돼요). Google AI Studio에서 결제를 등록하면 고르신 화풍으로 그려져요. 그동안은 임시 스케치를 쓰거나 「내 그림 넣기」로 직접 그린 그림을 넣을 수 있어요.'
    );
  }
  throw new Error(
    `그림을 그리지 못했어요. ${combined.message} ※ 그림 AI는 Google에 결제를 등록한 키에서만 돼요(무료 키는 글만 돼요). 설정에서 「연결 확인」을 눌러 쓸 수 있는 그림 모델도 확인해 보세요.`
  );
}

/**
 * JSON 으로 답을 받는 AI 요청 (체험판이 아닐 때만 부른다).
 * 그림책 길잡이(전문가 합평·구도 회의·판매 점검)에서 쓴다.
 */
export async function askAiForJson(params: {
  system: string;
  prompt: string;
  settings: AuthorSettings;
}): Promise<unknown> {
  const { system, prompt, settings } = params;
  const rawText =
    settings.provider === 'gemini'
      ? await callGeminiText(`${system}

${prompt}`, settings, true)
      : await callOpenAiText(`${system} 반드시 유효한 JSON만 반환하세요.`, prompt, settings, true);
  return parseJsonSafely<unknown>(rawText);
}

// --- Manuscript Coaching ---
function clampScore(value: unknown, fallback = 4): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(5, Math.max(1, Math.round(value)));
}

function buildDemoCoachingFeedback(params: {
  bookTitle: string;
  ageGroup: AgeGroup;
  pageText: string;
}): CoachingFeedback {
  const { bookTitle, ageGroup, pageText } = params;
  const text = pageText.trim();
  const rhythm = analyzeStoryRhythm(text, ageGroup);

  const hasDialogue = /["“'‘].+?["”'’]/.test(text);
  const hasSensoryOrEmotion =
    /(따뜻|포근|반짝|소리|향기|눈물|미소|웃|바람|빛|별|구름|달콤|시원|간질|두근)/.test(
      text
    );
  const hasPageTurner =
    /(\?|그때|과연|어디선가|문득|갑자기|그런데|다음|열렸|궁금)/.test(text);

  const longCount = rhythm.sentences.filter((s) => s.isTooLong).length;
  const ageFit =
    rhythm.sentenceCount === 0
      ? 2
      : longCount === 0
        ? 5
        : longCount <= 1
          ? 4
          : 3;

  const rhythmScore =
    rhythm.detectedMimeticWords.length >= 2 || rhythm.hasRepetitionRhythm
      ? 5
      : rhythm.detectedMimeticWords.length === 1
        ? 4
        : 3;

  const visualVividness = hasSensoryOrEmotion
    ? rhythm.detectedMimeticWords.length > 0
      ? 5
      : 4
    : 3;

  const emotionalWarmth = hasDialogue
    ? hasSensoryOrEmotion
      ? 5
      : 4
    : hasSensoryOrEmotion
      ? 4
      : 3;

  const pageTurning = hasPageTurner ? 5 : rhythm.sentenceCount >= 2 ? 4 : 3;

  // 체험판 점수는 4점까지만 (5점은 실제 AI 편집자가 판단)
  const cap = (n: number) => Math.min(4, n);
  const scores: CoachingRubricScores = {
    ageFit: cap(ageFit),
    rhythm: cap(rhythmScore),
    visualVividness: cap(visualVividness),
    emotionalWarmth: cap(emotionalWarmth),
    pageTurning: cap(pageTurning),
  };

  const strengths: string[] = [];
  if (longCount === 0 && rhythm.sentenceCount > 0) {
    strengths.push(
      `${getAgeGuideline(ageGroup).label} 독자가 숨을 고르며 듣기에 문장 길이가 아주 알맞아요.`
    );
  }
  if (rhythm.detectedMimeticWords.length > 0) {
    strengths.push(
      `의성어·의태어(${rhythm.detectedMimeticWords.slice(0, 3).join(', ')})가 살아 있어 귀에 쏙 들어오는 장면이 그려집니다.`
    );
  }
  if (hasDialogue) {
    strengths.push('인물의 말소리가 직접 들어가 있어 구연할 때 생동감이 크게 살아나요.');
  }
  if (strengths.length === 0) {
    strengths.push(`'${bookTitle}'만의 따뜻한 시선과 이야기의 중심 흐름이 또렷하게 느껴집니다.`);
  }

  const improvements: string[] = [];
  if (longCount > 0) {
    const firstLong = rhythm.sentences.find((s) => s.isTooLong);
    improvements.push(
      firstLong?.suggestion ??
        `권장 길이(${rhythm.recommendedMaxChars}자)를 넘긴 문장 ${longCount}개를 두 호흡으로 나누어 보세요.`
    );
  }
  if (rhythm.detectedMimeticWords.length === 0) {
    improvements.push(
      "소리와 움직임을 흉내 내는 말('사뿐사뿐', '반짝반짝', '토닥토닥' 등)을 한 개만 넣어도 아이의 눈이 반짝여요."
    );
  }
  if (!hasDialogue) {
    improvements.push(
      '설명 문장 사이에 주인공의 짧은 대사를 한 줄 넣으면 장면이 훨씬 입체적으로 바뀝니다.'
    );
  }
  if (!hasPageTurner) {
    improvements.push(
      '마지막 문장에 작은 물음표나 다음 장을 기다리게 하는 전환어("바로 그때!")를 살짝 얹어 보세요.'
    );
  }

  const firstSentence = rhythm.sentences[0]?.text ?? text;
  const trimmedHead = firstSentence.replace(/[.!?…]+$/, '');
  const rewriteSuggestion =
    rhythm.detectedMimeticWords.length === 0
      ? `${trimmedHead}였어요. 사뿐사뿐 발걸음을 옮기자, 저 멀리서 작은 별빛이 반짝반짝 손짓했지요. "어라, 저기 뭐가 있지?"`
      : `${trimmedHead}. 그 순간, 다정한 바람이 살랑 불어와 다음 장의 비밀을 살짝 들려주었어요. 과연 무엇이 기다리고 있을까요?`;

  return {
    overallComment: `'${bookTitle}' 원고를 소리 내어 읽어 보니, 평균 문장 길이 ${rhythm.avgCharsPerSentence}자(예상 낭독 ${rhythm.estimatedReadSeconds}초)로 ${rhythm.scoreLabel} 흐름이에요.`,
    scores,
    strengths,
    improvements,
    rewriteSuggestion,
    encouragement:
      '좋은 동화는 거창한 문장보다 아이의 손을 꼭 잡아 주는 한 줄의 온기에서 태어납니다. 지금 문장의 결이 참 다정하니 자신 있게 다음 장도 이어 가 보세요!',
    generatedBy: 'demo',
  };
}

export async function coachManuscript(params: {
  bookTitle: string;
  ageGroup: AgeGroup;
  pageText: string;
  fullSummary?: string;
  settings: AuthorSettings;
}): Promise<CoachingFeedback> {
  const { bookTitle, ageGroup, pageText, fullSummary, settings } = params;
  if (!pageText.trim()) {
    throw new Error('코칭을 받을 원고 본문을 먼저 입력해 주세요.');
  }

  if (settings.provider === 'demo') {
    return buildDemoCoachingFeedback({ bookTitle, ageGroup, pageText });
  }

  const ageInfo = getAgeGuideline(ageGroup);
  const prompt = `당신은 출판사 투고 원고와 신춘문예·공모전 응모작을 많이 읽어 온 아동문학 편집자입니다. 솔직하되 작가를 존중하는 말투로 말합니다.
작가는 등단과 출판을 준비하고 있습니다. 이 원고를 실제 투고 원고라고 생각하고 꼼꼼히 읽은 뒤 아래 JSON 형식으로 코칭해 주세요.

[작품 정보]
- 제목: ${bookTitle}
- 대상 연령: ${ageInfo.label} (${ageInfo.guide}, 쪽당 ${ageInfo.sentencesPerPage})
${fullSummary ? `- 전체 줄거리 맥락: ${fullSummary}` : ''}

[코칭 대상 원고]
${pageText}

[코칭 원칙]
- 고칠 점은 가장 중요한 1~2개만 고르고, 고칠 문장은 원고에서 그대로 따옴표로 인용한 뒤 어떻게 바꾸면 좋을지 말해 주세요.
- 리라이팅 예시는 작가의 문체·말투·낱말 고르는 버릇을 그대로 살리고, 필요한 곳만 손보세요.
- 점수 기준(모든 항목 공통): 5 = 그대로 투고해도 됨, 4 = 작은 손질만 필요, 3 = 출판 전에 손볼 곳이 있음, 2 = 구조를 손질해야 함, 1 = 다시 쓰기를 권함.
- 점수를 후하게 주지 마세요. 평범한 습작 원고는 3점이 기준이고, 5점은 정말 그대로 투고할 수 있을 때만 줍니다.
- rhythm은 소리 내어 읽었을 때의 문장 리듬(퇴고용)입니다.
- 교훈을 직접 말하는 문장, 어른의 시선으로 설명하는 문장, 흔한 설정(어디서 본 듯한 이야기)이 있으면 꼭 짚어 주세요.
- 리라이팅은 예시일 뿐입니다. 작가가 스스로 고칠 수 있도록 '왜' 바꾸는지를 improvements에 설명하세요.

[반환 JSON 스키마]
{
  "overallComment": "원고에 대한 솔직하고 존중하는 총평 (2문장: 가장 좋은 점 하나, 투고 전에 가장 먼저 고칠 점 하나)",
  "scores": {
    "ageFit": 1~5 정수,
    "rhythm": 1~5 정수,
    "visualVividness": 1~5 정수,
    "emotionalWarmth": 1~5 정수,
    "pageTurning": 1~5 정수
  },
  "strengths": ["잘 쓴 점 2~3가지"],
  "improvements": ["가장 중요한 고칠 점 1~2가지 (고칠 문장을 그대로 인용하고 바꿀 방향 제시)"],
  "rewriteSuggestion": "원고의 매력을 살리면서 리듬과 그림을 더한 리라이팅 예시",
  "encouragement": "작가를 응원하는 한 마디"
}`;

  const rawText =
    settings.provider === 'gemini'
      ? await callGeminiText(prompt, settings, true)
      : await callOpenAiText(
          '당신은 따뜻한 아동문학 수석 편집자입니다. 반드시 유효한 JSON만 반환하세요.',
          prompt,
          settings,
          true
        );

  const parsed = parseJsonSafely<Partial<CoachingFeedback>>(rawText);
  const rawScores = (parsed.scores ?? {}) as Partial<CoachingRubricScores>;

  return {
    overallComment:
      parsed.overallComment?.trim() || '따뜻한 시선이 느껴지는 좋은 원고입니다.',
    scores: {
      ageFit: clampScore(rawScores.ageFit),
      rhythm: clampScore(rawScores.rhythm),
      visualVividness: clampScore(rawScores.visualVividness),
      emotionalWarmth: clampScore(rawScores.emotionalWarmth),
      pageTurning: clampScore(rawScores.pageTurning),
    },
    strengths: Array.isArray(parsed.strengths) && parsed.strengths.length > 0
      ? parsed.strengths
      : ['이야기의 온기가 잘 전해집니다.'],
    improvements: Array.isArray(parsed.improvements) && parsed.improvements.length > 0
      ? parsed.improvements
      : ['소리 내어 읽으며 쉼표 위치를 한 번 더 점검해 보세요.'],
    rewriteSuggestion: parsed.rewriteSuggestion?.trim() || pageText,
    encouragement:
      parsed.encouragement?.trim() || '한 줄 한 줄에 담긴 다정함이 아이에게 그대로 전해질 거예요.',
    generatedBy: settings.provider,
  };
}

// --- 원고 전체 진단 (8가지) ---
export const DIAGNOSIS_CRITERIA: { key: string; label: string; question: string }[] = [
  { key: 'opening', label: '첫 장면', question: '첫 쪽에서 주인공과 문제가 바로 보이는가, 다음 장이 궁금한가' },
  { key: 'desire', label: '욕망과 결핍', question: '주인공이 무엇을 원하고 무엇이 모자란지 분명한가' },
  { key: 'structure', label: '구조', question: '시작-시도-위기-해결의 흐름이 있고, 주인공이 스스로 문제를 푸는가' },
  { key: 'ending', label: '결말 여운', question: '교훈을 말로 하지 않고 장면으로 끝내며 여운이 남는가' },
  { key: 'age', label: '연령 맞춤', question: '대상 연령의 낱말·문장 길이·관심사에 맞는가' },
  { key: 'originality', label: '고유함', question: '어디서 본 듯한 설정이 아니라 이 작가만의 시선이 있는가' },
  { key: 'pictureBook', label: '그림책다움', question: '그림이 할 일을 글이 다 설명하지 않는가, 장면이 바뀌는 리듬이 있는가' },
  { key: 'rhythm', label: '문장 리듬', question: '소리 내어 읽을 때 걸리는 곳 없이 리듬이 사는가' },
];

function buildDemoDiagnosis(book: StoryBook): ManuscriptDiagnosis {
  const pages = book.pages.filter((p) => p.text.trim());
  const texts = pages.map((p) => p.text.trim());
  const all = texts.join('\n');
  const first = texts[0] ?? '';
  const last = texts[texts.length - 1] ?? '';
  const rhythm = analyzeStoryRhythm(all, book.ageGroup);
  const tooLong = rhythm.sentences.filter((s) => s.isTooLong).length;
  const moralWords = /(깨달았|배웠|소중하다는|알게 되었|교훈|해야 한다|하면 안 된다)/;
  const desireWords = /(싶었|싶어|원했|바랐|갖고 싶|되고 싶|소원)/;
  const clicheWords = /(옛날 옛적|어느 날 갑자기|행복하게 살았|모두 친구가 되었)/;
  const explainWords = /(슬펐다|기뻤다|화가 났다|무서웠다|행복했다)/g;

  const item = (key: string, score: number, comment: string): ManuscriptDiagnosisItem => ({
    key,
    label: DIAGNOSIS_CRITERIA.find((c) => c.key === key)?.label ?? key,
    score: Math.max(1, Math.min(5, score)),
    comment,
  });

  const items: ManuscriptDiagnosisItem[] = [
    item(
      'opening',
      first.length === 0 ? 1 : first.length > 160 ? 2 : desireWords.test(first) || /[?？!]/.test(first) ? 4 : 3,
      first.length > 160
        ? '첫 쪽 설명이 길어요. 주인공이 무엇을 하고 있는 장면으로 바로 들어가 보세요.'
        : '첫 쪽에 주인공이 곤란해지는 순간이 보이면 심사위원이 다음 장을 넘깁니다.'
    ),
    item(
      'desire',
      desireWords.test(all) ? 4 : 2,
      desireWords.test(all)
        ? '주인공이 바라는 것이 글에 드러나요. 그것을 막는 것도 분명한지 확인해 보세요.'
        : '주인공이 무엇을 원하는지 한 문장으로 말할 수 있나요? 글에 그 마음이 보이게 해 주세요.'
    ),
    item(
      'structure',
      pages.length >= 8 ? 3 : pages.length >= 4 ? 3 : 2,
      `지금 ${pages.length}쪽이에요. 주인공이 두세 번 시도하고, 한 번 크게 실패한 뒤 스스로 해결하는지 확인해 보세요.`
    ),
    item(
      'ending',
      moralWords.test(last) ? 2 : 3,
      moralWords.test(last)
        ? '마지막 쪽에서 교훈을 말로 정리하고 있어요. 그 마음이 보이는 장면 하나로 바꿔 보세요.'
        : '마지막 장면이 처음 장면과 이어지면(되풀이·변화) 여운이 깊어져요.'
    ),
    item(
      'age',
      tooLong === 0 ? 4 : tooLong <= 2 ? 3 : 2,
      tooLong === 0
        ? '문장 길이가 대상 연령에 잘 맞아요.'
        : `대상 연령에 비해 긴 문장이 ${tooLong}개 있어요. 집필실 리듬 표시를 보며 나눠 보세요.`
    ),
    item(
      'originality',
      clicheWords.test(all) ? 2 : 3,
      clicheWords.test(all)
        ? '흔한 표현(예: 행복하게 살았어요)이 보여요. 이 이야기에서만 나올 수 있는 장면으로 바꿔 보세요.'
        : '설정이 흔하지 않은지, 작가만의 관찰이 한 군데라도 있는지 스스로 물어보세요.'
    ),
    item(
      'pictureBook',
      (all.match(explainWords)?.length ?? 0) > 2 ? 2 : 3,
      (all.match(explainWords)?.length ?? 0) > 2
        ? '감정을 말로 설명하는 문장이 여러 번 나와요. 그림과 행동이 보여 주게 맡겨 보세요.'
        : '쪽마다 그림이 그릴 수 있는 다른 장면이 있는지 확인해 보세요.'
    ),
    item(
      'rhythm',
      rhythm.hasRepetitionRhythm || rhythm.detectedMimeticWords.length > 0 ? 4 : 3,
      rhythm.summaryMessage
    ),
  ];

  const weakest = [...items].sort((a, b) => a.score - b.score)[0];
  return {
    summary: `체험판 진단이에요 (글자 모양으로만 살펴봤어요). 《${book.title}》은 ${pages.length}쪽, 약 ${all.replace(/\s/g, '').length}자예요. AI를 연결하면 편집자가 내용까지 읽고 진단해요.`,
    topPriority: `먼저 「${weakest.label}」부터 손봐 보세요. ${weakest.comment}`,
    items,
    generatedBy: 'demo',
    createdAt: new Date().toISOString(),
  };
}

export async function diagnoseManuscript(params: {
  book: StoryBook;
  settings: AuthorSettings;
}): Promise<ManuscriptDiagnosis> {
  const { book, settings } = params;
  const pages = book.pages.filter((p) => p.text.trim());
  if (pages.length === 0) {
    throw new Error('진단할 원고가 비어 있어요. 먼저 글을 써 주세요.');
  }
  if (settings.provider === 'demo') {
    return buildDemoDiagnosis(book);
  }

  const ageInfo = getAgeGuideline(book.ageGroup);
  const manuscript = pages
    .map((p, i) => `[${i + 1}쪽] ${p.text.trim()}`)
    .join('\n')
    .slice(0, 12000);
  const criteria = DIAGNOSIS_CRITERIA.map((c) => `- ${c.key} (${c.label}): ${c.question}`).join('\n');

  const prompt = `당신은 신춘문예·공모전 예심을 오래 맡아 온 아동문학 편집자입니다. 솔직하되 작가를 존중하는 말투로 말합니다.
아래 원고 전체를 처음부터 끝까지 읽고, 투고 전에 무엇을 고쳐야 하는지 진단해 주세요. 한 쪽씩이 아니라 작품 전체를 봅니다.

[작품 정보]
- 제목: ${book.title}
- 대상 연령: ${ageInfo.label} (${ageInfo.guide})

[원고]
${manuscript}

[진단 항목]
${criteria}

[원칙]
- 점수: 5 = 그대로 투고 가능, 4 = 작은 손질, 3 = 손볼 곳이 있음, 2 = 구조를 손질, 1 = 다시 쓰기를 권함. 평범한 습작은 3점이 기준입니다.
- comment 는 2문장 안: 원고의 구절을 짧게 인용해 근거를 대고, 어떻게 고치면 좋을지 방향을 말하세요. 대신 써 주지는 마세요.
- topPriority 는 가장 먼저 고칠 한 가지입니다.

[반환 JSON]
{
  "summary": "작품 전체에 대한 총평 2문장",
  "topPriority": "가장 먼저 고칠 한 가지 (1~2문장)",
  "items": [ { "key": "opening", "score": 1~5 정수, "comment": "..." }, ... 8개 모두 ]
}`;

  const rawText =
    settings.provider === 'gemini'
      ? await callGeminiText(prompt, settings, true)
      : await callOpenAiText(
          '당신은 아동문학 공모전 예심 편집자입니다. 반드시 유효한 JSON만 반환하세요.',
          prompt,
          settings,
          true
        );

  const parsed = parseJsonSafely<{
    summary?: string;
    topPriority?: string;
    items?: { key?: string; score?: unknown; comment?: string }[];
  }>(rawText);
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items = DIAGNOSIS_CRITERIA.map((c) => {
    const found = rawItems.find((it) => it && it.key === c.key);
    return {
      key: c.key,
      label: c.label,
      score: clampScore(found?.score, 3),
      comment: found?.comment?.trim() || '이 항목은 진단 결과를 받지 못했어요. 다시 진단해 보세요.',
    };
  });

  return {
    summary: parsed.summary?.trim() || '원고 전체를 읽었어요.',
    topPriority: parsed.topPriority?.trim() || '가장 낮은 점수 항목부터 살펴보세요.',
    items,
    generatedBy: settings.provider,
    createdAt: new Date().toISOString(),
  };
}

// --- Academy Lesson Practice Coaching ---
export async function coachLessonPractice(params: {
  lessonTitle: string;
  practicePrompt: string;
  userAnswer: string;
  demoFeedback: string;
  settings: AuthorSettings;
  /** 대상 연령 (없으면 설정의 기본 연령) */
  ageGroup?: AgeGroup;
}): Promise<string> {
  const { lessonTitle, practicePrompt, userAnswer, demoFeedback, settings } = params;
  const ageGroup: AgeGroup = params.ageGroup ?? settings.defaultAgeGroup ?? 'kindergarten';
  const trimmedAnswer = userAnswer.trim();
  if (!trimmedAnswer) {
    throw new Error('실습 답안을 작성한 뒤 첨삭을 요청해 주세요.');
  }

  if (settings.provider === 'demo') {
    const rhythm = analyzeStoryRhythm(trimmedAnswer, ageGroup);
    const hasQuote = /["“'‘].+?["”'’]/.test(trimmedAnswer);
    const notes: string[] = [];

    if (rhythm.detectedMimeticWords.length > 0) {
      notes.push(
        `의성어·의태어(${rhythm.detectedMimeticWords.slice(0, 2).join(', ')})를 넣어 장면이 훨씬 생생해졌어요.`
      );
    }
    if (hasQuote) {
      notes.push('인물의 대사가 들어가 소리 내어 읽을 때 호흡 변화가 잘 살아납니다.');
    }
    if (trimmedAnswer.length < 25) {
      notes.push('감각 단서(소리·빛·촉감)를 한 가지 더 보태면 문장이 더욱 풍성해질 거예요.');
    }

    const customLine =
      notes.length > 0
        ? `[작성하신 글 맞춤 분석] ${notes.join(' ')}\n\n[이번 강 수석 편집자 가이드]\n`
        : '[작성하신 글 맞춤 분석] 안정적인 문장 호흡으로 과제의 핵심을 잘 짚어내셨어요. 이제 소리 내어 읽으며 리듬을 한 번 더 다듬어 보세요.\n\n[이번 강 수석 편집자 가이드]\n';

    return `${customLine}${demoFeedback}`;
  }

  const ageInfo = getAgeGuideline(ageGroup);
  const prompt = `당신은 다정한 동화 창작 아카데미 멘토입니다.
수강생이 아래 실습 과제를 작성했습니다. 다음 순서로 4~6문장 내외로 따뜻하게 조언해 주세요.
1) 먼저 과제 조건(분량, 꼭 넣으라는 요소, 형식 등)을 지켰는지 한 문장으로 확인하고, 빠진 조건이 있으면 무엇인지 짚어 주세요.
2) 잘한 점을 답안의 구절을 인용해 구체적으로 칭찬하세요.
3) 더 매력적인 동화 문장으로 다듬을 팁 한 가지와 짧은 수정 예시를 주세요. 수강생의 문체는 살려 주세요.

- 레슨 제목: ${lessonTitle}
- 대상 연령: ${ageInfo.label} (${ageInfo.guide})
- 실습 과제: ${practicePrompt}
- 수강생 답안:
${trimmedAnswer}`;

  return settings.provider === 'gemini'
    ? callGeminiText(prompt, settings, false)
    : callOpenAiText(
        '당신은 따뜻한 아동문학 창작 아카데미 수석 편집자입니다.',
        prompt,
        settings,
        false
      );
}

export interface DiscoveredGeminiModels {
  textModels: string[];
  imageModels: string[];
}

interface RawGeminiModelEntry {
  name?: string;
  supportedGenerationMethods?: string[];
}

function classifyGeminiModels(rawModels: unknown[]): DiscoveredGeminiModels {
  const textModels: string[] = [];
  const imageModels: string[] = [];

  for (const item of rawModels) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as RawGeminiModelEntry;
    const rawName = typeof entry.name === 'string' ? entry.name : '';
    const id = rawName.replace(/^models\//, '').trim();
    if (!id) continue;

    const lower = id.toLowerCase();
    const methods = Array.isArray(entry.supportedGenerationMethods)
      ? entry.supportedGenerationMethods
      : [];

    if (
      lower.includes('imagen') ||
      lower.includes('-image') ||
      lower.includes('nano-banana') ||
      lower.includes('image-preview') ||
      methods.includes('predict')
    ) {
      if (!imageModels.includes(id)) imageModels.push(id);
      continue;
    }

    if (
      lower.startsWith('gemini-') &&
      methods.includes('generateContent') &&
      !lower.includes('embedding') &&
      !lower.includes('tts') &&
      !lower.includes('robotics')
    ) {
      if (!textModels.includes(id)) textModels.push(id);
    }
  }

  return { textModels, imageModels };
}

export async function fetchAvailableGeminiModels(
  apiKey: string
): Promise<DiscoveredGeminiModels> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('Gemini API 키를 먼저 입력해 주세요.');
  }
  const response = await fetchWithTimeout(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    { headers: { 'x-goog-api-key': trimmed } }
  );
  if (!response.ok) {
    throw new Error(`모델 목록을 받지 못했어요(오류 번호 ${response.status})`);
  }
  const data = await readJson<{ models?: unknown[] }>(response);
  return classifyGeminiModels(Array.isArray(data.models) ? data.models : []);
}

export async function testFamilyProxyConnection(
  familyPin: string,
  familyProxyBaseUrl = ''
): Promise<{
  ok: boolean;
  message: string;
  discoveredModels?: DiscoveredGeminiModels;
}> {
  const pin = familyPin.trim();
  if (!pin) {
    return {
      ok: false,
      message: '가족 비밀번호(PIN)를 먼저 입력해 주세요.',
    };
  }

  const url = resolveFamilyProxyUrl({ familyProxyBaseUrl });
  try {
    const response = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Family-Pin': pin,
      },
      body: JSON.stringify({ action: 'models' }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      models?: unknown[];
      error?: { message?: string; code?: string | number };
    };

    if (response.ok) {
      const rawList = Array.isArray(data.models) ? data.models : [];
      const discoveredModels = classifyGeminiModels(rawList);
      return {
        ok: true,
        message: `가족 공용 서버 연결 성공! (키 입력 없이 텍스트 ${discoveredModels.textModels.length}개 · 삽화 ${discoveredModels.imageModels.length}개 모델 사용 가능)`,
        discoveredModels,
      };
    }

    if (data.error?.code === 'NOT_CONFIGURED') {
      return { ok: false, message: '가족 서버 준비가 덜 됐어요. 관리자에게 알려 주세요.' };
    }
    if (response.status === 401) {
      return { ok: false, message: '가족 비밀번호(PIN)가 맞지 않아요. 다시 확인해 주세요.' };
    }
    return {
      ok: false,
      message: data.error?.message || `연결이 안 됐어요(오류 번호 ${response.status})`,
    };
  } catch (error) {
    return {
      ok: false,
      message: `가족 서버에 연결하지 못했어요: ${
        error instanceof Error ? error.message : '인터넷 연결을 확인해 주세요.'
      }`,
    };
  }
}

// --- API Key Connection Test ---
export async function testApiConnection(
  provider: 'gemini' | 'openai',
  apiKey: string
): Promise<{
  ok: boolean;
  message: string;
  discoveredModels?: DiscoveredGeminiModels;
}> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return {
      ok: false,
      message: 'API 키를 먼저 입력해 주세요.',
    };
  }

  try {
    if (provider === 'gemini') {
      const response = await fetchWithTimeout(
        'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
        { headers: { 'x-goog-api-key': trimmed } }
      );
      if (response.ok) {
        const data = await readJson<{ models?: unknown[] }>(response);
        const rawList = Array.isArray(data.models) ? data.models : [];
        const discoveredModels = classifyGeminiModels(rawList);
        return {
          ok: true,
          message: `Gemini 연결 성공! (텍스트 ${discoveredModels.textModels.length}개 · 삽화 ${discoveredModels.imageModels.length}개 모델 확인)`,
          discoveredModels,
        };
      }
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        return {
          ok: false,
          message: 'Gemini API 키가 맞지 않거나 권한이 없어요. 키를 다시 확인해 주세요.',
        };
      }
      return {
        ok: false,
        message: `연결이 안 됐어요(오류 번호 ${response.status})`,
      };
    }

    const response = await fetchWithTimeout('https://api.openai.com/v1/models', {
      headers: {
        Authorization: `Bearer ${trimmed}`,
      },
    });
    if (response.ok) {
      return {
        ok: true,
        message: 'OpenAI API 연결 성공! 키가 정상적으로 인증되었습니다.',
      };
    }
    if (response.status === 401) {
      return {
        ok: false,
        message: 'OpenAI API 키가 올바르지 않습니다.',
      };
    }
    return {
      ok: false,
      message: `연결이 안 됐어요(오류 번호 ${response.status})`,
    };
  } catch (error) {
    return {
      ok: false,
      message: `연결을 확인하지 못했어요: ${
        error instanceof Error ? error.message : '알 수 없는 오류'
      }`,
    };
  }
}
