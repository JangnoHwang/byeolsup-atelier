import { useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  ClipboardPaste,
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
import { copyText, isNativeApp, stripEmbeddedImages } from '../../services/fileExport';
import type { AIProviderMode, AgeGroup, ArtStyleId, AuthorSettings, ThemeId } from '../../types';
import type { CloudSyncState } from '../../store/useCloudSync';
import { CloudSyncPanel } from './CloudSyncPanel';

interface SettingsModalProps {
  settings: AuthorSettings;
  onUpdateSettings: (patch: Partial<AuthorSettings>) => void;
  onExportBackup: () => string;
  onImportBackup: (jsonText: string) => Promise<void>;
  onResetSamples: () => Promise<void>;
  onClose: () => void;
  onNotify: (message: string) => void;
  /** 서버 저장 (PC·휴대폰 같이 보기) */
  cloud?: CloudSyncState;
}

interface ModelOption {
  id: string;
  label: string;
}

// 2026-12 기준 Google 공식 모델 목록. 옛 모델(2.0·2.5·imagen)은 서비스가 끝나 뺐음.
const GEMINI_FREE_TEXT_MODELS: ModelOption[] = [
  { id: 'gemini-3.8-flash', label: '기본 추천 — 최신·빠름 (gemini-3.8-flash)' },
  { id: 'gemini-3.6-flash', label: '한 세대 전 — 안정 (gemini-3.6-flash)' },
  { id: 'gemini-3.5-flash-lite', label: '가벼움 — 아주 빠름 (gemini-3.5-flash-lite)' },
];

const GEMINI_PAID_TEXT_MODELS: ModelOption[] = [
  { id: 'gemini-3.1-pro-preview', label: '고급 — 글 품질 높음·느림 (gemini-3.1-pro-preview)' },
];

const GEMINI_FREE_IMAGE_MODELS: ModelOption[] = [
  { id: 'gemini-3.1-flash-image', label: '기본 추천 그림 — 장당 약 95원 (gemini-3.1-flash-image)' },
  { id: 'gemini-3.1-flash-lite-image', label: '빠르고 싼 그림 — 장당 약 50원 (gemini-3.1-flash-lite-image)' },
];

const GEMINI_PAID_IMAGE_MODELS: ModelOption[] = [
  { id: 'gemini-nano-banana-2.1', label: '최신 그림 — 장당 약 50원 (gemini-nano-banana-2.1)' },
  { id: 'gemini-3-pro-image', label: '고급 그림 — 장당 약 190원 (gemini-3-pro-image)' },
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
  cloud,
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
  // 안드로이드 앱 안에서는 파일 내려받기가 되지 않아 '글자로 복사'를 쓴다
  const native = isNativeApp();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteBusy, setPasteBusy] = useState(false);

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
    document.body.appendChild(a);
    a.click();
    a.remove();
    // 아이폰 사파리는 바로 지우면 내려받기가 실패할 수 있어 잠시 뒤에 정리
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    onNotify('작품 전체를 백업 파일로 내려받았어요. (AI 키·가족 비밀번호는 빼고 저장돼요)');
  };

  /** 작품 전체(그림 빼고)를 글자로 복사한다. 성공하면 true */
  const handleCopyBackup = async (): Promise<boolean> => {
    let ok = false;
    try {
      ok = await copyText(stripEmbeddedImages(onExportBackup()));
    } catch {
      ok = false;
    }
    onNotify(
      ok
        ? '작품 전체를 글자로 복사했어요. 카카오톡 "나와의 채팅"이나 메모 앱에 붙여 넣어 보관하세요. (그림은 빠져요)'
        : '복사하지 못했어요. 다시 한 번 눌러 주세요.'
    );
    return ok;
  };

  /** 바꾸기 전 자동 백업 — 웹은 파일로, 안드로이드 앱은 글자 복사로 */
  const autoBackup = async (): Promise<boolean> => {
    if (native) return handleCopyBackup();
    handleDownloadBackup();
    return true;
  };

  const handlePasteImport = async () => {
    const text = pasteText.trim();
    if (!text) {
      onNotify('복사해 둔 백업 글을 먼저 붙여 넣어 주세요.');
      return;
    }
    if (
      !window.confirm(
        native
          ? '붙여 넣은 백업으로 이 기기의 작품을 바꿀게요.\n\n바뀌기 전에 지금 작품을 글자로 복사해 둘게요. 계속할까요?'
          : '붙여 넣은 백업으로 이 기기의 작품을 바꿀게요.\n\n바뀌기 전에 지금 작품을 백업 파일로 자동으로 내려받을게요. 계속할까요?'
      )
    ) {
      return;
    }
    setPasteBusy(true);
    try {
      await autoBackup();
      await onImportBackup(text);
      setPasteText('');
      setPasteOpen(false);
      onNotify('붙여 넣은 백업을 불러왔어요!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '백업 글을 읽지 못했어요. 처음부터 끝까지 빠짐없이 붙여 넣었는지 확인해 주세요.');
    } finally {
      setPasteBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !window.confirm(
        native
          ? '백업 파일을 불러오면 지금 이 기기의 작품이 백업 내용으로 바뀌어요.\n\n바뀌기 전에 지금 작품을 글자로 복사해 둘게요. 계속할까요?'
          : '백업 파일을 불러오면 지금 이 기기의 작품이 백업 내용으로 바뀌어요.\n\n바뀌기 전에 지금 작품을 백업 파일로 자동으로 내려받을게요. 계속할까요?'
      )
    ) {
      e.target.value = '';
      return;
    }
    await autoBackup();
    try {
      const text = await file.text();
      await onImportBackup(text);
      onNotify('백업 파일을 불러왔어요!');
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
      <div className="w-full max-w-2xl bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        {/* 헤더 */}
        <div className="px-6 py-4 border-b border-[#EFE7DA] flex items-center justify-between bg-[#FAF6EE]">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#D97757]" />
            <div>
              <h2 className="font-serif-book font-bold text-lg text-[#2F2822]">
                AI 연결 및 작가 작업실 설정
              </h2>
              <p className="text-xs text-[#6B5E52]">
                AI 키는 이 기기에만 저장되고, 글·그림을 만들 때만 Google·OpenAI로 보내져요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-[#6B5E52] cursor-pointer"
            aria-label="설정 닫기"
          >
            <X className="w-5 h-5" />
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
            <h3 className="text-sm font-bold text-[#2F2822]">어떤 AI를 쓸까요?</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'demo',
                    title: '체험판',
                    desc: '연결 없이 무료로 맛보기 (예시 동화·그림)',
                  },
                  {
                    id: 'gemini',
                    title: 'Google Gemini',
                    desc: '구글 AI — 자연스러운 한국어 동화와 그림 (추천)',
                  },
                  {
                    id: 'openai',
                    title: 'OpenAI (챗GPT)',
                    desc: '챗GPT를 만든 회사의 글·그림 AI',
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
                가족 비밀번호로 연결 (추천)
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
                내 AI 키로 연결
              </button>
            </div>

            {settings.geminiUseFamilyProxy ? (
              <div className="space-y-2.5 rounded-xl bg-[#FFFDF9] border border-[#C9DEC9] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#3C5B42]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>가족 비밀번호 입력 — 이것만 넣으면 바로 쓸 수 있어요</span>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showFamilyPin ? 'text' : 'password'}
                      value={settings.familyPin}
                      onChange={(e) => onUpdateSettings({ familyPin: e.target.value })}
                      placeholder="가족 비밀번호"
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
                    {testingProvider === 'gemini' ? '확인 중...' : '연결 확인'}
                  </button>
                </div>
                <details className="text-xs text-[#6B5E52]">
                  <summary className="cursor-pointer py-1">고급 설정 (관리자용)</summary>
                <label className="block space-y-1 mt-1">
                  <span className="text-xs text-[#6B5E52]">
                    가족 서버 주소 — 비워 두면 기본 주소로 연결돼요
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
                </details>
                <p className="text-xs text-[#44634A] leading-relaxed">
                  가족 서버는 미리 준비돼 있어요. 비밀번호만 넣고 「연결 확인」을 눌러 주세요.
                </p>
              </div>
            ) : (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showGeminiKey ? 'text' : 'password'}
                    value={settings.geminiApiKey}
                    onChange={(e) => onUpdateSettings({ geminiApiKey: e.target.value })}
                    placeholder="Gemini AI 키 (AIza로 시작)"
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
                  {testingProvider === 'gemini' ? '확인 중...' : '연결 확인'}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 텍스트 모델 선택 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#6B5E52]">글 쓰는 AI (동화·첨삭)</span>
                  {discoveredGemini && (
                    <span className="text-[10px] text-[#44634A] font-semibold">
                      쓸 수 있는 AI {discoveredGemini.textModels.length}개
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
                    placeholder="예: gemini-3.8-flash"
                    className="w-full rounded-xl border border-[#D97757] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#2F2822]"
                  />
                )}
              </div>

              {/* 삽화(이미지) 모델 선택 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#6B5E52]">그림 그리는 AI (삽화)</span>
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
                    placeholder="예: gemini-3.1-flash-image"
                    className="w-full rounded-xl border border-[#D97757] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#2F2822]"
                  />
                )}
              </div>
            </div>
            <p className="text-xs text-[#6B5E52] leading-relaxed">
              '유료'라고 적힌 AI는 Google에 결제를 등록한 키에서만 돼요. 「연결 확인」을 누르면 지금 쓸 수 있는 목록이 채워져요.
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
                  placeholder="OpenAI AI 키 (sk-로 시작)"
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
                {testingProvider === 'openai' ? '확인 중...' : '연결 확인'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#6B5E52]">글 쓰는 AI (동화·첨삭)</span>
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
                <span className="text-xs text-[#6B5E52]">그림 그리는 AI (삽화)</span>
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

          {cloud && (
            <CloudSyncPanel
              cloud={cloud}
              familyPin={settings.familyPin}
              onChangePin={(pin) => onUpdateSettings({ familyPin: pin })}
            />
          )}

          {/* 데이터 백업 & 복원 */}
          <section className="rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
            <h4 className="text-sm font-bold text-[#2F2822]">작품 백업 및 복원</h4>
            <p className="text-xs text-[#6B5E52]">
              작품은 이 기기 안에만 저장돼요. 휴대폰을 바꾸거나 앱을 지웠다 다시 깔기 전에는 꼭 백업해 두세요. (AI 키·가족 비밀번호는 백업에 들어가지 않아요)
            </p>
            {native && (
              <p className="text-xs text-[#9A6B4F] bg-[#FAF6EE] rounded-xl px-3 py-2">
                휴대폰 앱에서는 파일 내려받기가 되지 않아요. 「작품 전체 글자로 복사」를 누른 뒤 카카오톡 &quot;나와의 채팅&quot;이나 메모 앱에 붙여 넣어 보관하세요. 다시 불러올 때는 「글자로 붙여 넣어 불러오기」를 쓰면 돼요. (그림은 빠지고 글·캐릭터·수업 기록이 담겨요)
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyBackup()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>작품 전체 글자로 복사</span>
              </button>
              <button
                type="button"
                onClick={() => setPasteOpen((v) => !v)}
                aria-expanded={pasteOpen}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>글자로 붙여 넣어 불러오기</span>
              </button>
              {!native && (
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>작품 전체 내려받기</span>
              </button>
              )}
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
                      native
                        ? '주의: 내가 쓴 작품·캐릭터·수업 기록이 모두 지워지고 처음 샘플만 남아요.\n\n지우기 전에 지금 작품을 글자로 복사해 둘게요. 계속할까요?'
                        : '주의: 내가 쓴 작품·캐릭터·수업 기록이 모두 지워지고 처음 샘플만 남아요.\n\n지우기 전에 지금 작품을 백업 파일로 자동으로 내려받을게요. 계속할까요?'
                    )
                  ) {
                    const backedUp = await autoBackup();
                    if (!backedUp && !window.confirm('백업 복사에 실패했어요. 그래도 지울까요?')) return;
                    await onResetSamples();
                    onNotify(native ? '작품을 글자로 복사해 두고, 처음 샘플 상태로 되돌렸어요.' : '백업 파일을 내려받고, 처음 샘플 상태로 되돌렸어요.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#ECCAC0] bg-[#F9EAE4]/60 hover:bg-[#F9EAE4] text-xs font-medium text-[#B35638] cursor-pointer ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>처음 상태로 되돌리기</span>
              </button>
            </div>
            {cloud?.enabled && (
              <p className="text-xs text-[#9A6B4F]">
                서버 저장이 켜져 있으면, 「처음 상태로 되돌리기」나 백업 불러오기를 해도 서버에 있는 작품은 지워지지 않고 다음에 맞출 때 이 기기로 다시 내려와요.
              </p>
            )}
            {pasteOpen && (
              <div className="space-y-2">
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={5}
                  placeholder="복사해 둔 백업 글을 여기에 길게 눌러 붙여 넣으세요."
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 text-xs text-[#2F2822] font-mono"
                  aria-label="백업 글 붙여 넣기"
                />
                <button
                  type="button"
                  onClick={() => void handlePasteImport()}
                  disabled={pasteBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97757] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{pasteBusy ? '불러오는 중…' : '이 글로 불러오기'}</span>
                </button>
              </div>
            )}
          </section>

          {/* 이전 버전 화면 (2026-12-05 보관본) */}
          <section className="rounded-2xl border border-[#E8DFD1] p-4 space-y-2">
            <h3 className="text-sm font-bold text-[#2F2822]">이전 버전 화면</h3>
            <p className="text-xs text-[#6B5E52] leading-relaxed">
              2026년 12월 5일까지 쓰던 화면을 그대로 보관해 두었어요. 두 화면을 비교해 볼 수 있어요.
              작품·캐릭터는 같이 보이지만, 새 버전에서 더한 기록(점검표·졸업 노트·10분 쓰기·투고 기록장)은 이전 화면에 나오지 않아요.
            </p>
            <a
              href="/v1/index.html"
              className="inline-flex items-center min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE] text-xs font-semibold text-[#2F2822]"
            >
              이전 버전 화면 열기
            </a>
          </section>
        </div>

        <div className="px-6 py-3.5 border-t border-[#EFE7DA] bg-[#FAF6EE] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#2F2822] hover:bg-[#443A32] text-white text-sm font-semibold cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
