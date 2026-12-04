import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Feather,
  ImagePlus,
  Loader2,
  Paintbrush,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../data/artStyles';
import { DAILY_PROMPTS } from '../../data/expressions';
import {
  estimateImageWon,
  generateFullStory,
  generateIllustration,
} from '../../services/aiService';
import type {
  AgeGroup,
  ArtStyleId,
  AuthorSettings,
  CharacterCard,
  StoryBook,
  StoryPage,
  StudioSeedDraft,
  WorldCard,
} from '../../types';

/** 최신 책에 그림 주소만 끼워 넣는다 (그 사이 고친 본문은 그대로 둔다) */
function insertPageImage(book: StoryBook, pageId: string, url: string): StoryBook {
  const index = book.pages.findIndex((p) => p.id === pageId);
  if (index === -1) return book;
  const isFirst = index === 0 || book.pages[index].pageNumber === 1;
  return {
    ...book,
    pages: book.pages.map((p) =>
      p.id === pageId ? { ...p, imageUrl: url, isSketch: false, illustrationStyle: book.artStyle } : p
    ),
    coverImageUrl: isFirst ? url : book.coverImageUrl || url,
  };
}

interface InstantStudioViewProps {
  settings: AuthorSettings;
  books: StoryBook[];
  characters: CharacterCard[];
  worlds: WorldCard[];
  seedDraft: StudioSeedDraft | null;
  onConsumeSeed: () => void;
  onSaveBook: (book: StoryBook) => Promise<StoryBook>;
  onOpenBook: (book: StoryBook) => void;
  onOpenInWorkshop: (bookId: string) => void;
  onNotify: (message: string) => void;
}

const MOOD_OPTIONS = [
  '포근하고 다정한',
  '반짝반짝 신비로운',
  '깔깔 웃음이 나는 유쾌한',
  '용기가 솟아나는 모험적인',
  '잠자리에 들기 좋은 잔잔한',
];

const MORAL_OPTIONS = [
  '다름을 존중하고 친구가 되는 마음',
  '실수해도 괜찮아, 다시 도전하는 용기',
  '작은 친절이 모여 큰 기적이 되는 법',
  '스스로를 사랑하고 믿는 마음',
  '가족과 함께 나누는 일상의 감사',
];

export function InstantStudioView({
  settings,
  books,
  characters,
  worlds,
  seedDraft,
  onConsumeSeed,
  onSaveBook,
  onOpenBook,
  onOpenInWorkshop,
  onNotify,
}: InstantStudioViewProps) {
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(settings.defaultAgeGroup);
  const [artStyle, setArtStyle] = useState<ArtStyleId>(settings.defaultArtStyle);
  const [topic, setTopic] = useState(
    '비 오는 날, 노란 장화를 신은 아기 오리가 무지개 끝을 찾아 떠나는 이야기'
  );
  const [mood, setMood] = useState(MOOD_OPTIONS[0]);
  const [moral, setMoral] = useState(MORAL_OPTIONS[0]);
  const [pageCount, setPageCount] = useState<number>(
    AGE_GROUP_META[settings.defaultAgeGroup].defaultPages
  );
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [selectedWorldIds, setSelectedWorldIds] = useState<string[]>([]);
  const [previousBookId, setPreviousBookId] = useState<string>('');

  const [draftBook, setDraftBook] = useState<StoryBook | null>(null);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [loadingPageId, setLoadingPageId] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);
  // 동화 글을 만든 뒤 고른 화풍으로 그림도 바로 이어서 그릴지 (이 기기에 기억)
  const [autoIllustrate, setAutoIllustrate] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('byeolsup-auto-illustrate') !== 'off';
    } catch {
      return true;
    }
  });
  // 그림 요금 안내 문구 (대략)
  const wonPerImage = estimateImageWon(settings);
  const formatWon = (won: number) => `약 ${won.toLocaleString('ko-KR')}원`;
  const priceHint = (pages: number) =>
    wonPerImage === null
      ? '그림마다 요금이 들어요'
      : `그림 1장 ${formatWon(wonPerImage)} · ${pages}쪽이면 ${formatWon(
          Math.round((wonPerImage * pages) / 10) * 10
        )}`;

  const toggleAutoIllustrate = (next: boolean) => {
    setAutoIllustrate(next);
    try {
      window.localStorage.setItem('byeolsup-auto-illustrate', next ? 'on' : 'off');
    } catch {
      /* 저장 못 해도 이번에는 적용 */
    }
  };

  // 삽화를 기다리는 사이 고친 내용을 잃지 않도록 항상 최신 초안을 들고 있는다
  const draftRef = useRef<StoryBook | null>(draftBook);
  useEffect(() => {
    draftRef.current = draftBook;
  }, [draftBook]);

  /** 최신 초안에 그림을 끼워 넣고 화면에 반영한 뒤 저장한다 */
  const applyImageToLatestDraft = async (
    bookId: string,
    pageId: string,
    url: string
  ): Promise<boolean> => {
    const latest = draftRef.current;
    if (!latest || latest.id !== bookId || !latest.pages.some((p) => p.id === pageId)) {
      return false;
    }
    const next = insertPageImage(latest, pageId, url);
    draftRef.current = next;
    setDraftBook(next);
    const saved = await onSaveBook(next);
    // 저장 시각만 반영 (저장하는 동안 고친 내용은 덮어쓰지 않음)
    setDraftBook((prev) =>
      prev && prev.id === saved.id ? { ...prev, updatedAt: saved.updatedAt } : prev
    );
    return true;
  };

  // 아카데미·홈·카드집·서재에서 넘어온 시드 적용
  useEffect(() => {
    if (!seedDraft) return;
    if (seedDraft.topic) setTopic(seedDraft.topic);
    if (seedDraft.ageGroup) {
      setAgeGroup(seedDraft.ageGroup);
      setPageCount((AGE_GROUP_META[seedDraft.ageGroup] ?? AGE_GROUP_META.kindergarten).defaultPages);
    }
    if (seedDraft.artStyle) setArtStyle(seedDraft.artStyle);
    if (seedDraft.characterIds) setSelectedCharIds(seedDraft.characterIds);
    if (seedDraft.worldIds) setSelectedWorldIds(seedDraft.worldIds);
    if (seedDraft.previousBookId) {
      setPreviousBookId(seedDraft.previousBookId);
      const prev = books.find((b) => b.id === seedDraft.previousBookId);
      if (prev) {
        setAgeGroup(prev.ageGroup);
        setArtStyle(prev.artStyle);
        setSelectedCharIds(prev.characterIds);
        setSelectedWorldIds(prev.worldIds);
        setTopic(`${prev.title}의 뒤를 잇는 새로운 모험`);
      }
    }
    onConsumeSeed();
  }, [books, onConsumeSeed, seedDraft]);

  const toggleCharacter = (id: string) => {
    setSelectedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleWorld = (id: string) => {
    setSelectedWorldIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerateStory = async () => {
    if (!topic.trim()) {
      onNotify('동화의 주제나 한 줄 아이디어를 입력해 주세요.');
      return;
    }

    setStudioError(null);
    setIsGeneratingStory(true);
    try {
      const selectedCharacters = characters.filter((c) =>
        selectedCharIds.includes(c.id)
      );
      const selectedWorlds = worlds.filter((w) => selectedWorldIds.includes(w.id));
      const previousBook = books.find((b) => b.id === previousBookId);

      const generated = await generateFullStory(
        {
          topic: topic.trim(),
          ageGroup,
          artStyle,
          mood,
          moral,
          pageCount,
          selectedCharacters,
          selectedWorlds,
          previousBook,
          authorName: settings.authorName,
        },
        settings
      );

      const saved = await onSaveBook({
        ...generated,
        pages: generated.pages.map((p) => ({ ...p, aiAssisted: true })),
      });
      draftRef.current = saved;
      setDraftBook(saved);
      const willIllustrate = settings.provider !== 'demo' && autoIllustrate;
      onNotify(
        settings.provider === 'demo'
          ? `‘${saved.title}’ 초안과 체험판 그림이 완성되어 내 서재에 저장되었어요!`
          : willIllustrate
            ? `‘${saved.title}’ 글이 완성됐어요! 이어서 고르신 화풍으로 그림을 그리고 있어요.`
            : `‘${saved.title}’ 글이 완성됐어요! 「고른 화풍으로 삽화 모두 그리기」를 누르면 그림을 그려요.`
      );
      if (willIllustrate) {
        void handleGenerateAllIllustrations(saved);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '동화를 생성하는 중 오류가 발생했어요.';
      setStudioError(msg);
      onNotify(msg);
    } finally {
      setIsGeneratingStory(false);
    }
  };

  const handleGenerateSinglePageImage = async (page: StoryPage) => {
    if (!draftBook) return;
    setStudioError(null);
    setLoadingPageId(page.id);
    try {
      const url = await generateIllustration({
        scenePrompt: page.imagePrompt || page.sceneDescription,
        characterBible: draftBook.characterBiblePrompt,
        style: draftBook.artStyle,
        settings,
      });

      const applied = await applyImageToLatestDraft(draftBook.id, page.id, url);
      if (applied) onNotify(`${page.pageNumber}쪽 삽화를 완성했어요!`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '삽화 생성에 실패했어요.';
      setStudioError(msg);
      onNotify(msg);
    } finally {
      setLoadingPageId(null);
    }
  };

  const handleGenerateAllIllustrations = async (bookArg?: StoryBook) => {
    const startBook = bookArg ?? draftRef.current ?? draftBook;
    if (!startBook) return;
    setStudioError(null);
    const bookId = startBook.id;
    const pageIds = startBook.pages.map((p) => p.id);
    const total = pageIds.length;
    setBatchProgress({ done: 0, total });

    try {
      for (let i = 0; i < pageIds.length; i++) {
        // 매 장마다 최신 초안에서 장면 설명을 읽는다 (그 사이 고친 내용 반영)
        const latest = draftRef.current;
        if (!latest || latest.id !== bookId) break;
        const page = latest.pages.find((p) => p.id === pageIds[i]);
        if (!page) {
          setBatchProgress({ done: i + 1, total });
          continue;
        }
        setLoadingPageId(page.id);
        const url = await generateIllustration({
          scenePrompt: page.imagePrompt || page.sceneDescription,
          characterBible: latest.characterBiblePrompt,
          style: latest.artStyle,
          settings,
        });
        await applyImageToLatestDraft(bookId, page.id, url);
        setBatchProgress({ done: i + 1, total });
      }
      onNotify('모든 페이지의 삽화가 일관된 화풍으로 완성되었어요!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '일괄 삽화 생성 중 오류가 발생했어요.';
      setStudioError(msg);
      onNotify(msg);
    } finally {
      setLoadingPageId(null);
      setBatchProgress(null);
    }
  };

  const updateDraftPage = (pageId: string, patch: Partial<StoryPage>) => {
    if (!draftBook) return;
    setDraftBook({
      ...draftBook,
      pages: draftBook.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)),
    });
  };

  const handleUploadPageImage = (
    pageId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !draftBook) return;
    const bookId = draftBook.id;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        try {
          const applied = await applyImageToLatestDraft(bookId, pageId, reader.result);
          if (applied) onNotify('직접 준비하신 그림을 페이지에 넣었어요!');
        } catch (err) {
          setStudioError(err instanceof Error ? err.message : '그림을 넣지 못했어요.');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddPage = async () => {
    if (!draftBook) return;
    const nextNum = draftBook.pages.length + 1;
    const newPage: StoryPage = {
      id: `page-${Date.now()}`,
      pageNumber: nextNum,
      text: '새로운 장면의 이야기를 여기에 적어 보세요.',
      sceneDescription: `${draftBook.title}의 새로운 장면`,
      imagePrompt: `${draftBook.characterBiblePrompt}, warm magical scene`,
      narrationNote: '천천히 호기심 어린 목소리로 읽어 주세요.',
    };
    const saved = await onSaveBook({
      ...draftBook,
      pages: [...draftBook.pages, newPage],
    });
    setDraftBook(saved);
  };

  const handleDeletePage = async (pageId: string) => {
    if (!draftBook || draftBook.pages.length <= 1) return;
    const filtered = draftBook.pages
      .filter((p) => p.id !== pageId)
      .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    const saved = await onSaveBook({ ...draftBook, pages: filtered });
    setDraftBook(saved);
  };

  // AI 초안을 참고 글로 옆에 두고, 빈 원고지에 내 글로 다시 쓰기
  const handleStartRewritePractice = async () => {
    if (!draftBook) return;
    const now = new Date().toISOString();
    const stamp = Date.now();
    const practiceBook: StoryBook = {
      ...draftBook,
      id: `book-${stamp}`,
      title: `${draftBook.title} (내 글)`,
      isSample: false,
      createdAt: now,
      updatedAt: now,
      pages: draftBook.pages.map((p, i) => ({
        ...p,
        id: `page-${stamp}-${i + 1}`,
        text: '',
        referenceText: p.text,
        aiAssisted: undefined,
      })),
    };
    const saved = await onSaveBook(practiceBook);
    onNotify(`‘${saved.title}’을 만들었어요. AI 글을 보며 한 쪽씩 내 문장으로 써 보세요!`);
    onOpenInWorkshop(saved.id);
  };

  const handleSaveManualEdits = async () => {
    if (!draftBook) return;
    const saved = await onSaveBook(draftBook);
    setDraftBook(saved);
    onNotify('수정하신 동화책 내용을 저장했어요!');
  };

  return (
    <div className="space-y-6">
      {/* 상단 배너 */}
      <div className="atelier-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-[#D97757] uppercase tracking-wider">
            동화 스튜디오
          </span>
          <h2 className="text-2xl font-bold font-serif-book text-[#2F2822] mt-1">
            아이디어 한 줄에서 그림책 한 권까지
          </h2>
          <p className="text-sm text-[#6B5E52] mt-1">
            대상 연령과 화풍, 주인공을 고르면 스토리와 일관된 삽화 설계도가 바로 피어납니다.
          </p>
          <p className="text-xs text-[#6B4A8A] mt-2 leading-relaxed">
            AI가 쓴 동화를 보며 이야기 짜는 법을 익혀 보세요. 다 만든 뒤 「AI 초안 보며 내 글로
            쓰기」를 누르면, AI 글을 옆에 두고 한 쪽씩 내 문장으로 바꿔 쓸 수 있어요.
            (공모전에 낼 때는 그해 공고의 AI 규정을 확인해요.)
          </p>
        </div>

        <div className="text-xs px-3.5 py-2 rounded-xl bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]">
          현재 엔진:{' '}
          <strong className="text-[#2F2822]">
            {settings.provider === 'demo'
              ? '체험판 (AI 연결 전)'
              : settings.provider === 'gemini'
              ? `Gemini (${settings.geminiTextModel})`
              : `OpenAI (${settings.openaiTextModel})`}
          </strong>
        </div>
      </div>

      {/* 레시피 입력 패널 */}
      <section className="atelier-card rounded-3xl p-6 sm:p-7 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 왼쪽 7칸: 주제, 연령, 분위기/교훈 */}
          <div className="lg:col-span-7 space-y-5">
            {/* 대상 연령 */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#2F2822]">
                1. 누구에게 들려줄 이야기인가요?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(Object.keys(AGE_GROUP_META) as AgeGroup[]).map((key) => {
                  const meta = AGE_GROUP_META[key];
                  const active = ageGroup === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setAgeGroup(key);
                        setPageCount(meta.defaultPages);
                      }}
                      className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#F9EAE4] border-[#D97757] shadow-xs'
                          : 'bg-[#FAF6EE] border-[#E8DFD1] hover:bg-[#F3ECE0]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#2F2822]">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-[#6B5E52] mt-0.5">
                        {meta.range} · 기본 {meta.defaultPages}쪽
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 이야기 씨앗 / 주제 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#2F2822]">
                  2. 이야기의 씨앗 (주제 또는 상황)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next =
                      DAILY_PROMPTS[Math.floor(Math.random() * DAILY_PROMPTS.length)];
                    setTopic(next);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[#D97757] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>영감 랜덤 뽑기</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="예: 잠들기 싫어서 이불 밖으로 도망친 아기 별똥별이 숲속 부엉이를 만나는 이야기"
                className="w-full rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE] p-3.5 text-sm text-[#2F2822] focus:outline-none focus:border-[#D97757]"
              />
            </div>

            {/* 분위기 / 교훈 / 장면 수 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">분위기</span>
                <select
                  value={mood}
                  onChange={(e) => setMood(e.target.value)}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-xs text-[#2F2822]"
                >
                  {MOOD_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">담고 싶은 마음</span>
                <select
                  value={moral}
                  onChange={(e) => setMoral(e.target.value)}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-xs text-[#2F2822]"
                >
                  {MORAL_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">
                  장면 수 ({pageCount}쪽)
                </span>
                <input
                  type="range"
                  min={4}
                  max={10}
                  value={pageCount}
                  onChange={(e) => setPageCount(Number(e.target.value))}
                  className="w-full accent-[#D97757] mt-2"
                />
              </label>
            </div>
          </div>

          {/* 오른쪽 5칸: 캐릭터/세계관/시리즈 연결 */}
          <div className="lg:col-span-5 space-y-4 bg-[#FAF6EE]/70 rounded-2xl border border-[#E8DFD1] p-4">
            <div className="space-y-2">
              <span className="text-xs font-bold text-[#2F2822]">
                3. 출연 캐릭터 고르기 (선택 시 외형 일관성 유지)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {characters.map((c) => {
                  const selected = selectedCharIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCharacter(c.id)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#D97757] border-[#D97757] text-white font-semibold'
                          : 'bg-[#FFFDF9] border-[#E8DFD1] text-[#6B5E52]'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold text-[#2F2822]">
                4. 배경 세계관 고르기 (선택)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {worlds.map((w) => {
                  const selected = selectedWorldIds.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => toggleWorld(w.id)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#6E8B74] border-[#6E8B74] text-white font-semibold'
                          : 'bg-[#FFFDF9] border-[#E8DFD1] text-[#6B5E52]'
                      }`}
                    >
                      {w.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1.5 pt-1">
              <span className="text-xs font-bold text-[#2F2822]">
                5. 시리즈 이어쓰기 (기존 동화의 다음 편)
              </span>
              <select
                value={previousBookId}
                onChange={(e) => setPreviousBookId(e.target.value)}
                className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 text-xs text-[#2F2822]"
              >
                <option value="">새로운 독립 이야기 쓰기</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    《{b.title}》 다음 편으로 이어쓰기
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* 5종 화풍 비주얼 갤러리 */}
        <div className="space-y-2.5 pt-2 border-t border-[#EFE7DA]">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#2F2822]">
              6. 그림책 화풍 선택 (모든 페이지에 통일 적용)
            </label>
            <span className="text-xs text-[#6B5E52]">
              {ART_STYLE_PRESETS.find((s) => s.id === artStyle)?.recommendedFor}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {ART_STYLE_PRESETS.map((preset) => {
              const active = artStyle === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setArtStyle(preset.id)}
                  className={`rounded-2xl border overflow-hidden text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#D97757] ring-2 ring-[#D97757]/25 bg-[#F9EAE4]/45'
                      : 'border-[#E8DFD1] bg-[#FFFDF9] hover:border-[#CBBBA4]'
                  }`}
                >
                  <div className="aspect-[4/3] bg-[#F3ECE0] overflow-hidden">
                    <img
                      src={preset.previewImage}
                      alt={preset.nameKo}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2.5 space-y-1">
                    <div className="text-xs font-bold text-[#2F2822] truncate">
                      {preset.nameKo}
                    </div>
                    <div className="flex gap-1">
                      {preset.palette.slice(0, 4).map((hex) => (
                        <span
                          key={`${preset.id}-${hex}`}
                          className="w-3 h-3 rounded-full border border-black/10"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {studioError && !draftBook && (
          <div className="rounded-2xl bg-[#F9EAE4] border border-[#D97757] p-4 flex items-start justify-between gap-3 text-xs sm:text-sm text-[#B35638]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">요청 처리 중 안내가 필요해요</p>
                <p className="leading-relaxed">{studioError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStudioError(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
              aria-label="오류 알림 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {settings.provider !== 'demo' && (
            <label className="inline-flex items-center gap-2 min-h-11 text-sm text-[#2F2822] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoIllustrate}
                onChange={(e) => toggleAutoIllustrate(e.target.checked)}
                className="w-5 h-5 accent-[#B9583A]"
              />
              <span>
                그림도 함께 그리기
                <span className="block text-xs text-[#6B5E52]">
                  {priceHint(pageCount)} (대략) · 끄면 임시 스케치만
                </span>
              </span>
            </label>
          )}
          <button
            type="button"
            onClick={handleGenerateStory}
            disabled={isGeneratingStory}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#D97757] hover:bg-[#C66546] disabled:opacity-50 text-white text-sm font-bold shadow-sm cursor-pointer transition-colors"
          >
            {isGeneratingStory ? (
              <>
                <Loader2 className="w-4.5 h-4.5 animate-spin" />
                <span>동화 이야기와 장면 스케치를 피우는 중...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4.5 h-4.5" />
                <span>동화 한 권 즉시 피워내기</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* 생성 결과 & 일러스트 작업대 */}
      {draftBook && (
        <section className="atelier-card rounded-3xl p-6 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFE7DA] pb-5">
            <div className="space-y-1.5 flex-1 min-w-[240px]">
              <span className="text-xs font-bold text-[#6E8B74]">
                방금 피어난 동화책 작업대
              </span>
              <input
                type="text"
                value={draftBook.title}
                onChange={(e) =>
                  setDraftBook({ ...draftBook, title: e.target.value })
                }
                className="block w-full font-serif-book font-bold text-2xl text-[#2F2822] bg-transparent border-b border-transparent focus:border-[#D97757] focus:outline-none"
              />
              <input
                type="text"
                value={draftBook.subtitle}
                onChange={(e) =>
                  setDraftBook({ ...draftBook, subtitle: e.target.value })
                }
                className="block w-full text-sm text-[#6B5E52] bg-transparent border-b border-transparent focus:border-[#D97757] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleGenerateAllIllustrations()}
                disabled={Boolean(batchProgress)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Paintbrush className="w-4 h-4" />
                <span>
                  {batchProgress
                    ? `삽화 그리는 중 (${batchProgress.done}/${batchProgress.total})`
                    : '고른 화풍으로 삽화 모두 그리기'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSaveManualEdits}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>변경 저장</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenBook(draftBook)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>그림책으로 보기</span>
              </button>
              <button
                type="button"
                onClick={() => void handleStartRewritePractice()}
                title="AI 글은 옆에 참고로 두고, 빈 원고지에 내 문장으로 다시 써요"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-11 rounded-xl bg-[#6B4A8A] hover:bg-[#5A3D75] text-white text-xs font-semibold cursor-pointer"
              >
                <Feather className="w-4 h-4" />
                <span>AI 초안 보며 내 글로 쓰기</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInWorkshop(draftBook.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#DDD5EB] bg-[#F0EDF6] text-xs font-semibold text-[#675785] cursor-pointer"
              >
                <Feather className="w-4 h-4" />
                <span>이대로 집필실에서 고치기</span>
              </button>
            </div>
          </div>

          {/* 캐릭터 일관성 바이블 */}
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-4 space-y-1.5">
            <label className="text-xs font-bold text-[#2F2822]">
              모든 그림에서 지키는 생김새·화풍 약속 (그림을 그릴 때마다 함께 보내져요)
            </label>
            <input
              type="text"
              value={draftBook.characterBiblePrompt}
              onChange={(e) =>
                setDraftBook({
                  ...draftBook,
                  characterBiblePrompt: e.target.value,
                })
              }
              className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 text-xs text-[#6B5E52]"
            />
          </div>

          {/* 작업대 안 오류 안내 — 그림을 보다가도 바로 보이게 */}
          {studioError && (
          <div className="rounded-2xl bg-[#F9EAE4] border border-[#D97757] p-4 flex items-start justify-between gap-3 text-xs sm:text-sm text-[#B35638]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">요청 처리 중 안내가 필요해요</p>
                <p className="leading-relaxed">{studioError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStudioError(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
              aria-label="오류 알림 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

          {/* 임시 스케치 안내 */}
          {settings.provider !== 'demo' &&
            draftBook.pages.some((p) => p.isSketch) && (
              <div className="rounded-2xl bg-[#FCF4DF] border border-[#EED9A1] p-4 text-xs sm:text-sm text-[#6B4E10] leading-relaxed">
                <p className="font-bold">지금 보이는 그림은 임시 스케치예요.</p>
                <p>
                  위의 「고른 화풍으로 삽화 모두 그리기」를 누르면 고르신 화풍으로 AI가 쪽마다 그림을 그려요.
                  한 쪽만 바꾸려면 그 쪽의 「이 장면 다시 그리기」를 누르세요.
                  (그림 AI는 Google에 결제를 등록한 키에서만 돼요 · {priceHint(draftBook.pages.length)}, 대략)
                </p>
              </div>
            )}

          {/* 페이지별 카드 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {draftBook.pages.map((page) => {
              const isBusy = loadingPageId === page.id;
              return (
                <div
                  key={page.id}
                  className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[#F3ECE0] relative overflow-hidden">
                      {page.imageUrl ? (
                        <img
                          src={page.imageUrl}
                          alt={`${page.pageNumber}쪽 삽화`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#8B7B6B] p-6 text-center">
                          삽화 버튼을 눌러 이 장면의 그림을 그려 보세요
                        </div>
                      )}
                      {settings.provider !== 'demo' &&
                        page.isSketch &&
                        !isBusy && (
                          <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#2F2822]/75 text-xs font-semibold text-white">
                            임시 스케치
                          </span>
                        )}
                      {isBusy && (
                        <div className="absolute inset-0 bg-[#2F2822]/45 flex items-center justify-center text-white text-xs font-semibold gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>붓을 놀리는 중...</span>
                        </div>
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#FFFDF9]/90 border border-[#E8DFD1] text-xs font-bold text-[#2F2822]">
                        {page.pageNumber}쪽
                      </span>
                      {draftBook.pages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePage(page.id)}
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[#FFFDF9]/90 text-[#B35638] hover:bg-[#F9EAE4] cursor-pointer"
                          aria-label={`${page.pageNumber}쪽 삭제`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="p-4 space-y-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[#6B5E52]">
                          동화 본문
                        </span>
                        <textarea
                          rows={3}
                          value={page.text}
                          onChange={(e) =>
                            updateDraftPage(page.id, { text: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE]/60 p-2.5 font-serif-book text-sm text-[#2F2822] leading-relaxed"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[#6B5E52]">
                          그림 주문 글 (고친 뒤 「이 장면 다시 그리기」)
                        </span>
                        <input
                          type="text"
                          value={page.imagePrompt}
                          onChange={(e) =>
                            updateDraftPage(page.id, {
                              imagePrompt: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE]/60 px-2.5 py-1.5 text-xs text-[#6B5E52]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGenerateSinglePageImage(page)}
                      disabled={isBusy}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#D97757] hover:bg-[#C66546] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>이 장면 다시 그리기</span>
                    </button>
                    <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-medium text-[#2F2822] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>내 그림 넣기</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadPageImage(page.id, e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void handleAddPage()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-dashed border-[#CBBBA4] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#6B5E52] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>새 장면 페이지 추가하기</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
