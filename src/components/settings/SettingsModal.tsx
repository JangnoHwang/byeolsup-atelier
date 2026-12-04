import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../data/artStyles';
import {
  testApiConnection,
  testFamilyProxyConnection,
  type DiscoveredGeminiModels,
} from '../../services/aiService';
import type { AIProviderMode, AgeGroup, ArtStyleId, AuthorSettings, ThemeId } from '../../types';

interface SettingsModalProps {
  settings: AuthorSettings;
  onUpdateSettings: (patch: Partial<AuthorSettings>) => void;
  onExportBackup: () => string;
  onImportBackup: (jsonText: string) => Promise<void>;
  onResetSamples: () => Promise<void>;
  onClose: () => void;
  onNotify: (message: string) => void;
}

interface ModelOption {
  id: string;
  label: string;
}

const GEMINI_FREE_TEXT_MODELS: ModelOption[] = [
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (무료 추천 · 빠름)' },
  { id: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite (초고속 경량)' },
  { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash (안정 구버전)' },
];

const GEMINI_PAID_TEXT_MODELS: ModelOption[] = [
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (유료 추천 · 최고 문학 품질)' },
  { id: 'gemini-3-pro-preview', label: 'gemini-3-pro-preview (유료 최신 Pro)' },
  { id: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview (최신 세대)' },
];

const GEMINI_FREE_IMAGE_MODELS: ModelOption[] = [
  { id: 'gemini-2.5-flash-image', label: 'gemini-2.5-flash-image (기본 삽화 추천)' },
  { id: 'imagen-3.0-generate-002', label: 'imagen-3.0-generate-002 (안정형)' },
];

const GEMINI_PAID_IMAGE_MODELS: ModelOption[] = [
  { id: 'imagen-4.0-generate-001', label: 'imagen-4.0-generate-001 (유료 추천 · 고화질)' },
  { id: 'imagen-4.0-ultra-generate-001', label: 'imagen-4.0-ultra-generate-001 (유료 최고화질)' },
  { id: 'imagen-4.0-fast-generate-001', label: 'imagen-4.0-fast-generate-001 (유료 고속)' },
  { id: 'gemini-3-pro-image-preview', label: 'gemini-3-pro-image-preview (유료 네이티브 Pro)' },
];

const ALL_PRESET_GEMINI_TEXT = new Set([
  ...GEMINI_FREE_TEXT_MODELS.map((m) => m.id),
  ...GEMINI_PAID_TEXT_MODELS.map((m) => m.id),
]);

const ALL_PRESET_GEMINI_IMAGE = new Set([
  ...GEMINI_FREE_IMAGE_MODELS.map((m) => m.id),
  ...GEMINI_PAID_IMAGE_MODELS.map((m) => m.id),
]);

const OPENAI_TEXT_MODELS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'];
const OPENAI_IMAGE_MODELS = ['gpt-image-1', 'dall-e-3'];

export function SettingsModal({
  settings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetSamples,
  onClose,
  onNotify,
}: SettingsModalProps) {
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showFamilyPin, setShowFamilyPin] = useState(false);
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [testingProvider, setTestingProvider] = useState<'gemini' | 'openai' | null>(null);
  const [testResult, setTestResult] = useState<{
    provider: 'gemini' | 'openai';
    ok: boolean;
    message: string;
  } | null>(null);
  const [discoveredGemini, setDiscoveredGemini] =
    useState<DiscoveredGeminiModels | null>(null);
  const [customTextMode, setCustomTextMode] = useState(false);
  const [customImageMode, setCustomImageMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleTest = async (provider: 'gemini' | 'openai') => {
    setTestingProvider(provider);
    setTestResult(null);
    if (provider === 'gemini' && settings.geminiUseFamilyProxy) {
      const res = await testFamilyProxyConnection(
        settings.familyPin,
        settings.familyProxyBaseUrl
      );
      setTestResult({ provider: 'gemini', ok: res.ok, message: res.message });
      if (res.ok && res.discoveredModels) {
        setDiscoveredGemini(res.discoveredModels);
      }
      setTestingProvider(null);
      return;
    }

    const key = provider === 'gemini' ? settings.geminiApiKey : settings.openaiApiKey;
    const res = await testApiConnection(provider, key);
    setTestResult({ provider, ok: res.ok, message: res.message });
    if (provider === 'gemini' && res.ok && res.discoveredModels) {
      setDiscoveredGemini(res.discoveredModels);
    }
    setTestingProvider(null);
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `byeolsup-atelier-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('모든 동화책과 학습 기록을 JSON 파일로 백업했어요.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await onImportBackup(text);
      onNotify('백업 파일을 성공적으로 불러왔어요!');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '백업 파일을 읽는 중 오류가 발생했어요.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2F2822]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* 헤더 */}
        <div className="px-6 py-4 border-b border-[#EFE7DA] flex items-center justify-between bg-[#FAF6EE]">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#D97757]" />
            <div>
              <h2 className="font-serif-book font-bold text-lg text-[#2F2822]">
                AI 연결 및 작가 작업실 설정
              </h2>
              <p className="text-xs text-[#6B5E52]">
                API 키는 외부 서버가 아닌 이 브라우저 내부에만 안전하게 저장됩니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-[#6B5E52] cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* 작가 기본 프로필 */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#2F2822]">작가 기본 정보</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">작가 필명</span>
                <input
                  type="text"
                  value={settings.authorName}
                  onChange={(e) => onUpdateSettings({ authorName: e.target.value })}
                  placeholder="별숲 작가"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-sm text-[#2F2822]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">기본 대상 연령</span>
                <select
                  value={settings.defaultAgeGroup}
                  onChange={(e) =>
                    onUpdateSettings({ defaultAgeGroup: e.target.value as AgeGroup })
                  }
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-sm text-[#2F2822]"
                >
                  {(Object.keys(AGE_GROUP_META) as AgeGroup[]).map((age) => (
                    <option key={age} value={age}>
                      {AGE_GROUP_META[age].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">기본 삽화 화풍</span>
                <select
                  value={settings.defaultArtStyle}
                  onChange={(e) =>
                    onUpdateSettings({ defaultArtStyle: e.target.value as ArtStyleId })
                  }
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-sm text-[#2F2822]"
                >
                  {ART_STYLE_PRESETS.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.nameKo}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* 작업실 감성 테마 */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#2F2822]">작업실 감성 테마</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'paper',
                    title: '따뜻한 종이 서재',
                    desc: '햇살과 한지 질감의 포근한 기본 테마',
                    colors: ['#FAF6EE', '#D97757', '#6E8B74'],
                  },
                  {
                    id: 'blossom',
                    title: '봄꽃 파스텔',
                    desc: '화사한 벚꽃 핑크와 민트빛 작업실',
                    colors: ['#FDF6F7', '#D86882', '#5D9688'],
                  },
                  {
                    id: 'moonlight',
                    title: '달빛 다크 서재',
                    desc: '밤에 침대에서 눈 편한 밤하늘 다크모드',
                    colors: ['#161925', '#E0896C', '#7DA386'],
                  },
                ] as { id: ThemeId; title: string; desc: string; colors: string[] }[]
              ).map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t.id })}
                    className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#F9EAE4] border-[#D97757] shadow-xs'
                        : 'bg-[#FAF6EE] border-[#E8DFD1] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#2F2822]">
                        {t.title}
                      </span>
                      <div className="flex gap-1">
                        {t.colors.map((hex) => (
                          <span
                            key={hex}
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B5E52] leading-snug">
                      {t.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* AI 공급자 선택 */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#2F2822]">동화·삽화 생성 AI 모드</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'demo',
                    title: '데모 스튜디오',
                    desc: 'API 키 없이 즉시 동화·삽화·첨삭 체험',
                  },
                  {
                    id: 'gemini',
                    title: 'Google Gemini',
                    desc: '자연스러운 한국어 창작 + 고화질 삽화',
                  },
                  {
                    id: 'openai',
                    title: 'OpenAI (GPT)',
                    desc: 'GPT 스토리 창작 + GPT Image / DALL·E',
                  },
                ] as { id: AIProviderMode; title: string; desc: string }[]
              ).map((item) => {
                const active = settings.provider === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ provider: item.id })}
                    className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#F9EAE4] border-[#D97757] shadow-xs'
                        : 'bg-[#FAF6EE] border-[#E8DFD1] hover:bg-[#F3ECE0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#2F2822]">
                        {item.title}
                      </span>
                      {active && <Sparkles className="w-4 h-4 text-[#D97757]" />}
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B5E52] leading-snug">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Gemini 설정 */}
          <section className="rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE]/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#2F2822]">Google Gemini 설정</h4>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#44634A] underline"
              >
                Google AI Studio에서 키 발급받기 ↗
              </a>
            </div>

            {/* 연결 방식 전환: 가족 공용 서버 vs 직접 API 키 */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FFFDF9] border border-[#E8DFD1]">
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ geminiUseFamilyProxy: true });
                  setTestResult(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  settings.geminiUseFamilyProxy
                    ? 'bg-[#6E8B74] text-white'
                    : 'text-[#6B5E52] hover:text-[#2F2822]'
                }`}
              >
                가족 공용 서버 (PIN만 입력)
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ geminiUseFamilyProxy: false });
                  setTestResult(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  !settings.geminiUseFamilyProxy
                    ? 'bg-[#D97757] text-white'
                    : 'text-[#6B5E52] hover:text-[#2F2822]'
                }`}
              >
                API 키 직접 입력
              </button>
            </div>

            {settings.geminiUseFamilyProxy ? (
              <div className="space-y-2.5 rounded-xl bg-[#FFFDF9] border border-[#C9DEC9] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#3C5B42]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>가족 공용 비밀번호(PIN) 입력 — 와이프 폰은 이것만 넣으면 끝!</span>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showFamilyPin ? 'text' : 'password'}
                      value={settings.familyPin}
                      onChange={(e) => onUpdateSettings({ familyPin: e.target.value })}
                      placeholder="가족 비밀번호 입력 (예: 1234)"
                      className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 pr-10 text-sm text-[#2F2822]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFamilyPin((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-[#8B7B6B] cursor-pointer"
                      aria-label="가족 비밀번호 표시 전환"
                    >
                      {showFamilyPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTest('gemini')}
                    disabled={testingProvider === 'gemini'}
                    className="px-3.5 py-2 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {testingProvider === 'gemini' ? '확인 중...' : 'PIN 확인'}
                  </button>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#6B5E52]">
                    공용 서버 주소 (비워두면 기본 https://byeolsup-atelier.vercel.app 자동 연결)
                  </span>
                  <input
                    type="text"
                    value={settings.familyProxyBaseUrl}
                    onChange={(e) =>
                      onUpdateSettings({ familyProxyBaseUrl: e.target.value })
                    }
                    placeholder="https://byeolsup-atelier.vercel.app"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-1.5 text-xs text-[#2F2822]"
                  />
                </label>
                <p className="text-[11px] text-[#44634A] leading-relaxed">
                  Vercel 프로젝트의 <strong>Settings → Environment Variables</strong>에{' '}
                  <code>GEMINI_API_KEY</code>와 <code>FAMILY_PIN</code>을 한 번만 등록해 두면, 와이프분 폰(웹·APK)에서는 API 키 없이 PIN만으로 바로 사용됩니다.
                </p>
              </div>
            ) : (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showGeminiKey ? 'text' : 'password'}
                    value={settings.geminiApiKey}
                    onChange={(e) => onUpdateSettings({ geminiApiKey: e.target.value })}
                    placeholder="AIzaSy... 형태의 Gemini API 키 입력"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 pr-10 text-sm text-[#2F2822]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-[#8B7B6B] cursor-pointer"
                    aria-label="Gemini API 키 표시 전환"
                  >
                    {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleTest('gemini')}
                  disabled={testingProvider === 'gemini'}
                  className="px-3.5 py-2 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {testingProvider === 'gemini' ? '확인 중...' : '연결 테스트'}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 텍스트 모델 선택 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#6B5E52]">텍스트(스토리·코칭) 모델</span>
                  {discoveredGemini && (
                    <span className="text-[10px] text-[#44634A] font-semibold">
                      키 모델 {discoveredGemini.textModels.length}개 반영됨
                    </span>
                  )}
                </div>
                <select
                  value={
                    customTextMode ||
                    (!ALL_PRESET_GEMINI_TEXT.has(settings.geminiTextModel) &&
                      !(discoveredGemini?.textModels ?? []).includes(
                        settings.geminiTextModel
                      ))
                      ? '__custom__'
                      : settings.geminiTextModel
                  }
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomTextMode(true);
                    } else {
                      setCustomTextMode(false);
                      onUpdateSettings({ geminiTextModel: e.target.value });
                    }
                  }}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 text-xs text-[#2F2822]"
                >
                  <optgroup label="무료 · 균형 추천">
                    {GEMINI_FREE_TEXT_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="유료 결제 · 최고급 문학 품질">
                    {GEMINI_PAID_TEXT_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  {discoveredGemini &&
                    discoveredGemini.textModels.some(
                      (id) => !ALL_PRESET_GEMINI_TEXT.has(id)
                    ) && (
                      <optgroup label="내 API 키에서 불러온 추가 모델">
                        {discoveredGemini.textModels
                          .filter((id) => !ALL_PRESET_GEMINI_TEXT.has(id))
                          .map((id) => (
                            <option key={id} value={id}>
                              {id}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  <option value="__custom__">직접 모델명 입력...</option>
                </select>
                {(customTextMode ||
                  (!ALL_PRESET_GEMINI_TEXT.has(settings.geminiTextModel) &&
                    !(discoveredGemini?.textModels ?? []).includes(
                      settings.geminiTextModel
                    ))) && (
                  <input
                    type="text"
                    value={settings.geminiTextModel}
                    onChange={(e) =>
                      onUpdateSettings({ geminiTextModel: e.target.value })
                    }
                    placeholder="예: gemini-2.5-pro"
                    className="w-full rounded-xl border border-[#D97757] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#2F2822]"
                  />
                )}
              </div>

              {/* 삽화(이미지) 모델 선택 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#6B5E52]">삽화(이미지) 모델</span>
                  <button
                    type="button"
                    onClick={() => void handleTest('gemini')}
                    disabled={testingProvider === 'gemini'}
                    className="inline-flex items-center gap-1 text-[10px] text-[#44634A] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>내 키 모델 불러오기</span>
                  </button>
                </div>
                <select
                  value={
                    customImageMode ||
                    (!ALL_PRESET_GEMINI_IMAGE.has(settings.geminiImageModel) &&
                      !(discoveredGemini?.imageModels ?? []).includes(
                        settings.geminiImageModel
                      ))
                      ? '__custom__'
                      : settings.geminiImageModel
                  }
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomImageMode(true);
                    } else {
                      setCustomImageMode(false);
                      onUpdateSettings({ geminiImageModel: e.target.value });
                    }
                  }}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 text-xs text-[#2F2822]"
                >
                  <optgroup label="기본 · Gemini 삽화">
                    {GEMINI_FREE_IMAGE_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="유료 결제 · Imagen 4 / Pro 고화질">
                    {GEMINI_PAID_IMAGE_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  {discoveredGemini &&
                    discoveredGemini.imageModels.some(
                      (id) => !ALL_PRESET_GEMINI_IMAGE.has(id)
                    ) && (
                      <optgroup label="내 API 키에서 불러온 추가 이미지 모델">
                        {discoveredGemini.imageModels
                          .filter((id) => !ALL_PRESET_GEMINI_IMAGE.has(id))
                          .map((id) => (
                            <option key={id} value={id}>
                              {id}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  <option value="__custom__">직접 모델명 입력...</option>
                </select>
                {(customImageMode ||
                  (!ALL_PRESET_GEMINI_IMAGE.has(settings.geminiImageModel) &&
                    !(discoveredGemini?.imageModels ?? []).includes(
                      settings.geminiImageModel
                    ))) && (
                  <input
                    type="text"
                    value={settings.geminiImageModel}
                    onChange={(e) =>
                      onUpdateSettings({ geminiImageModel: e.target.value })
                    }
                    placeholder="예: imagen-4.0-generate-001"
                    className="w-full rounded-xl border border-[#D97757] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#2F2822]"
                  />
                )}
              </div>
            </div>
            <p className="text-[11px] text-[#6B5E52] leading-relaxed">
              유료 모델(`gemini-2.5-pro`, `imagen-4.0` 등)은 Google AI Studio에서{' '}
              <strong>결제(Billing) 연결된 프로젝트</strong>의 API 키를 입력하면 바로 동작하며, 키 입력 후 <strong>「연결 테스트」</strong>를 누르면 내 키로 쓸 수 있는 최신 모델 목록이 자동으로 채워집니다.
            </p>
            {testResult?.provider === 'gemini' && (
              <div
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl ${
                  testResult.ok
                    ? 'bg-[#EAF1EB] text-[#3C5B42]'
                    : 'bg-[#F9EAE4] text-[#B35638]'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </section>

          {/* OpenAI 설정 */}
          <section className="rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE]/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#2F2822]">OpenAI 설정</h4>
              <a
                href="https://platform.openai.com/api-keys"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#B35638] underline"
              >
                OpenAI Platform에서 키 발급받기 ↗
              </a>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showOpenaiKey ? 'text' : 'password'}
                  value={settings.openaiApiKey}
                  onChange={(e) => onUpdateSettings({ openaiApiKey: e.target.value })}
                  placeholder="sk-... 형태의 OpenAI API 키 입력"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 pr-10 text-sm text-[#2F2822]"
                />
                <button
                  type="button"
                  onClick={() => setShowOpenaiKey((v) => !v)}
                  className="absolute right-2.5 top-2.5 text-[#8B7B6B] cursor-pointer"
                  aria-label="OpenAI API 키 표시 전환"
                >
                  {showOpenaiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleTest('openai')}
                disabled={testingProvider === 'openai'}
                className="px-3.5 py-2 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50"
              >
                {testingProvider === 'openai' ? '확인 중...' : '연결 테스트'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#6B5E52]">텍스트(스토리·코칭) 모델</span>
                <input
                  list="openai-text-models"
                  value={settings.openaiTextModel}
                  onChange={(e) => onUpdateSettings({ openaiTextModel: e.target.value })}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#2F2822]"
                />
                <datalist id="openai-text-models">
                  {OPENAI_TEXT_MODELS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#6B5E52]">삽화(이미지) 모델</span>
                <input
                  list="openai-image-models"
                  value={settings.openaiImageModel}
                  onChange={(e) => onUpdateSettings({ openaiImageModel: e.target.value })}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#2F2822]"
                />
                <datalist id="openai-image-models">
                  {OPENAI_IMAGE_MODELS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>
            </div>
            {testResult?.provider === 'openai' && (
              <div
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl ${
                  testResult.ok
                    ? 'bg-[#EAF1EB] text-[#3C5B42]'
                    : 'bg-[#F9EAE4] text-[#B35638]'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </section>

          {/* 데이터 백업 & 복원 */}
          <section className="rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
            <h4 className="text-sm font-bold text-[#2F2822]">작품 백업 및 복원</h4>
            <p className="text-xs text-[#6B5E52]">
              브라우저를 바꾸거나 오래 보관하고 싶을 때 JSON 파일로 안전하게 내려받고 다시 불러올 수 있어요.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>전체 데이터 백업 (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>백업 파일 불러오기</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={async () => {
                  if (
                    window.confirm(
                      '현재 작품을 모두 초기 샘플(몽실이·지우개 왕국·할머니 주전자) 상태로 되돌릴까요?'
                    )
                  ) {
                    await onResetSamples();
                    onNotify('초기 샘플 동화와 캐릭터로 되돌렸어요.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#ECCAC0] bg-[#F9EAE4]/60 hover:bg-[#F9EAE4] text-xs font-medium text-[#B35638] cursor-pointer ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>샘플 데이터 초기화</span>
              </button>
            </div>
          </section>
        </div>

        <div className="px-6 py-3.5 border-t border-[#EFE7DA] bg-[#FAF6EE] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#2F2822] hover:bg-[#443A32] text-white text-sm font-semibold cursor-pointer"
          >
            설정 저장하고 닫기
          </button>
        </div>
      </div>
    </div>
  );
}
