import type { VoicePresetId } from '../types';
import { splitKoreanSentences } from './rhythmAnalyzer';

export interface VoicePresetConfig {
  id: VoicePresetId;
  label: string;
  pitch: number;
  rate: number;
}

export const VOICE_PRESETS: Record<VoicePresetId, VoicePresetConfig> = {
  'gentle-mom': {
    id: 'gentle-mom',
    label: '다정한 엄마',
    pitch: 1.05,
    rate: 0.92,
  },
  'bright-child': {
    id: 'bright-child',
    label: '명랑한 아이',
    pitch: 1.25,
    rate: 1.02,
  },
  'calm-narrator': {
    id: 'calm-narrator',
    label: '차분한 해설자',
    pitch: 0.95,
    rate: 0.88,
  },
};

export interface SpeakSegmentsOptions {
  text: string;
  /** 사용자 속도 배율 (1 = 프리셋 기본 속도). 실제 속도 = 프리셋 rate × 이 값 */
  rate?: number;
  preset?: VoicePresetId;
  voiceURI?: string;
  onSegmentStart?: (index: number, segment: string) => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

let activeSessionToken = 0;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function filterKoreanVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices.filter((voice) => {
    const lang = (voice.lang || '').toLowerCase();
    return lang.startsWith('ko');
  });
}

export function getKoreanVoicesSync(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  try {
    return filterKoreanVoices(window.speechSynthesis.getVoices());
  } catch {
    return [];
  }
}

export function getKoreanVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!isSpeechSupported()) {
    return Promise.resolve([]);
  }

  const immediate = getKoreanVoicesSync();
  if (immediate.length > 0) {
    return Promise.resolve(immediate);
  }

  return new Promise((resolve) => {
    let settled = false;
    const synth = window.speechSynthesis;

    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        synth.removeEventListener('voiceschanged', handleVoicesChanged);
      } catch {
        // 구형 브라우저 방어
      }
      resolve(getKoreanVoicesSync());
    };

    const handleVoicesChanged = () => {
      const voices = getKoreanVoicesSync();
      if (voices.length > 0 || synth.getVoices().length > 0) {
        finish();
      }
    };

    try {
      synth.addEventListener('voiceschanged', handleVoicesChanged);
    } catch {
      // 일부 브라우저에서 addEventListener 미지원 시 타임아웃으로 처리
    }

    window.setTimeout(finish, timeoutMs);
  });
}

export function stopSpeaking(): void {
  activeSessionToken += 1;
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch (error) {
    console.warn('[ttsService] 음성 중지 중 오류:', error);
  }
}

function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 0.95;
  return Math.min(2.0, Math.max(0.5, rate));
}

function resolveSelectedVoice(voiceURI?: string): SpeechSynthesisVoice | undefined {
  const koVoices = getKoreanVoicesSync();
  if (voiceURI) {
    const matched = koVoices.find((v) => v.voiceURI === voiceURI);
    if (matched) return matched;

    try {
      const all = window.speechSynthesis.getVoices();
      const anyMatched = all.find((v) => v.voiceURI === voiceURI);
      if (anyMatched) return anyMatched;
    } catch {
      // ignore
    }
  }
  return koVoices.find((v) => v.default) ?? koVoices[0];
}

export function speakSegments(options: SpeakSegmentsOptions): () => void {
  const {
    text,
    rate,
    preset = 'gentle-mom',
    voiceURI,
    onSegmentStart,
    onEnd,
    onError,
  } = options;

  if (!isSpeechSupported()) {
    onError?.('이 브라우저는 Web Speech 음성 합성을 지원하지 않습니다.');
    return () => {};
  }

  const segments = splitKoreanSentences(text);
  if (segments.length === 0) {
    onEnd?.();
    return () => {};
  }

  // 기존 재생 안전 중단 후 새 세션 토큰 발급
  stopSpeaking();
  const sessionToken = activeSessionToken;

  const presetConfig = VOICE_PRESETS[preset] ?? VOICE_PRESETS['gentle-mom'];
  // 프리셋 고유 속도에 사용자 속도 배율을 곱한다 (프리셋을 바꾸면 빠르기도 달라지게)
  const userRate = typeof rate === 'number' && Number.isFinite(rate) ? rate : 1;
  const effectiveRate = clampRate(presetConfig.rate * userRate);
  const selectedVoice = resolveSelectedVoice(voiceURI);

  /** onend/onerror 가 오지 않는 브라우저를 위한 안전 시간 (글자 수 기준, 넉넉하게) */
  const safetyTimeoutFor = (segment: string) =>
    Math.round(Math.max(6000, (segment.length * 400) / effectiveRate) + 3000);

  const speakAt = (index: number) => {
    if (sessionToken !== activeSessionToken) return;

    if (index >= segments.length) {
      onEnd?.();
      return;
    }

    const segment = segments[index];
    try {
      const utterance = new SpeechSynthesisUtterance(segment);
      utterance.lang = selectedVoice?.lang || 'ko-KR';
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.pitch = presetConfig.pitch;
      utterance.rate = effectiveRate;

      let advanced = false;
      let safetyTimer: number | undefined;
      const clearSafety = () => {
        if (safetyTimer !== undefined) {
          window.clearTimeout(safetyTimer);
          safetyTimer = undefined;
        }
      };
      const moveNext = () => {
        clearSafety();
        if (advanced || sessionToken !== activeSessionToken) return;
        advanced = true;
        speakAt(index + 1);
      };

      utterance.onstart = () => {
        if (sessionToken !== activeSessionToken) return;
        onSegmentStart?.(index, segment);
      };

      utterance.onend = () => {
        moveNext();
      };

      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        clearSafety();
        if (sessionToken !== activeSessionToken) return;
        const code = event?.error || 'unknown';
        // 사용자 중지나 새 문장 시작에 의한 중단은 정상 흐름으로 처리
        if (code === 'interrupted' || code === 'canceled') {
          return;
        }
        activeSessionToken += 1;
        onError?.(`읽어 주다가 멈췄어요(오류: ${code}). 다시 눌러 주세요.`);
      };

      // 일부 브라우저에서 onstart가 누락되는 경우를 대비해 발화 직전에도 인덱스 알림 보완
      onSegmentStart?.(index, segment);
      window.speechSynthesis.speak(utterance);

      // 끝 알림이 끝내 오지 않으면 다음 문장(또는 종료)으로 넘어간다
      safetyTimer = window.setTimeout(() => {
        safetyTimer = undefined;
        if (advanced || sessionToken !== activeSessionToken) return;
        advanced = true;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          if (sessionToken === activeSessionToken) speakAt(index + 1);
        }, 60);
      }, safetyTimeoutFor(segment));
    } catch (error) {
      if (sessionToken !== activeSessionToken) return;
      activeSessionToken += 1;
      onError?.(
        error instanceof Error
          ? error.message
          : '음성 낭독을 시작하지 못했습니다.'
      );
    }
  };

  // cancel() 직후 speak() 호출 시 크롬에서 무음 처리되는 현상을 피하기 위해 짧은 틱 후 시작
  window.setTimeout(() => {
    if (sessionToken === activeSessionToken) {
      speakAt(0);
    }
  }, 40);

  return () => {
    if (sessionToken === activeSessionToken) {
      stopSpeaking();
    }
  };
}
