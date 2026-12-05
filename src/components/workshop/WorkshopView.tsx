import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BookOpen,
  History,
  ImagePlus,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Printer,
  Save,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../data/artStyles';
import {
  EXPRESSION_ITEMS,
  REVISION_CHECKLIST,
  SPEECH_VERBS,
  STORY_CLOSERS,
  STORY_OPENERS,
} from '../../data/expressions';
import { coachManuscript, generateIllustration } from '../../services/aiService';
import {
  compositionPrompt,
  formatSavedAt,
  normalizeComposition,
  normalizeJourney,
  SHOT_LABELS,
  withStepSaved,
  TEXT_PLACE_LABELS,
} from '../../services/journey';
import { primaryBtn, secondaryBtn } from '../common/ModalShell';
import { JourneyPanel } from './journey/JourneyPanel';
import { SplitPagesModal } from './SplitPagesModal';
import { applySplit } from '../../services/pageSplitter';
import { BookTransferModal } from '../library/BookTransferModal';
import { SubmissionExportModal } from './SubmissionExportModal';
import { VersionsModal } from './VersionsModal';
import { analyzeStoryRhythm, countManuscriptPaper } from '../../services/rhythmAnalyzer';
import { keepOtherVersion, subscribeRemoteBooks } from '../../services/cloudSync';
import {
  isSpeechSupported,
  speakSegments,
  stopSpeaking,
} from '../../services/ttsService';
import type {
  AgeGroup,
  AuthorSettings,
  CharacterCard,
  CoachingFeedback,
  ExpressionItem,
  NavTab,
  StoryBook,
  StoryPage,
  WorldCard,
} from '../../types';

interface WorkshopViewProps {
  books: StoryBook[];
  characters: CharacterCard[];
  worlds: WorldCard[];
  selectedBookId: string | null;
  settings: AuthorSettings;
  onSelectBookId: (id: string) => void;
  onSaveBook: (book: StoryBook) => Promise<StoryBook>;
  onOpenBook: (book: StoryBook) => void;
  onNotify: (message: string) => void;
  onNavigate?: (tab: NavTab) => void;
  /** 더미북 PDF로 저장 (인쇄 화면) */
  onPrintBook?: (book: StoryBook) => void;
}

type RightTab = 'coaching' | 'checklist' | 'treasure';
type WorkshopModal = 'submission' | 'versions' | 'transfer' | null;
type TreasureCategory = ExpressionItem['category'] | 'verbs' | 'formulas';

const SCORE_LABELS: { key: keyof CoachingFeedback['scores']; label: string }[] = [
  { key: 'ageFit', label: '연령 적합도' },
  { key: 'rhythm', label: '문장 리듬' },
  { key: 'visualVividness', label: '장면 생생함' },
  { key: 'emotionalWarmth', label: '감정 공감' },
  { key: 'pageTurning', label: '페이지 넘김' },
];

const TREASURE_TABS: { id: TreasureCategory; label: string }[] = [
  { id: 'sound', label: '소리' },
  { id: 'motion', label: '움직임' },
  { id: 'light', label: '빛·질감' },
  { id: 'emotion', label: '마음' },
  { id: 'nature', label: '자연' },
  { id: 'verbs', label: '대화동사' },
  { id: 'formulas', label: '첫/끝문장' },
];

export function WorkshopView({
  books,
  characters,
  worlds,
  selectedBookId,
  settings,
  onSelectBookId,
  onSaveBook,
  onOpenBook,
  onNotify,
  onNavigate,
  onPrintBook,
}: WorkshopViewProps) {
  const activeSourceBook =
    books.find((b) => b.id === selectedBookId) ?? books[0] ?? null;

  const [workingBook, setWorkingBook] = useState<StoryBook | null>(
    activeSourceBook
  );
  const [pageIdx, setPageIdx] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>('coaching');
  const [treasureCat, setTreasureCat] = useState<TreasureCategory>('sound');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [coaching, setCoaching] = useState<CoachingFeedback | null>(null);
  const [coachingBusy, setCoachingBusy] = useState(false);
  const [showReference, setShowReference] = useState(false);
  // 편집자 제안을 넣기 전 원고 (되돌리기용)
  const [rewriteUndo, setRewriteUndo] = useState<{
    pageId: string;
    text: string;
    aiAssisted?: boolean;
  } | null>(null);
  const [illustBusy, setIllustBusy] = useState(false);
  const [isSpeakingPage, setIsSpeakingPage] = useState(false);
  const [workshopError, setWorkshopError] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<WorkshopModal>(null);
  const [showOutline, setShowOutline] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  const [showMemo, setShowMemo] = useState(false);
  const [showRhythm, setShowRhythm] = useState(false);
  /** null이면 단계·그림 여부로 저절로 정함 */
  const [showArt, setShowArt] = useState<boolean | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = useRef<HTMLElement>(null);

  // 자동 저장용: 최신 원고, 마지막으로 저장된 원고(같은 객체면 저장할 것 없음), 최신 저장 함수
  const workingRef = useRef<StoryBook | null>(workingBook);
  const savedSnapshotRef = useRef<StoryBook | null>(activeSourceBook);
  const onSaveBookRef = useRef(onSaveBook);
  onSaveBookRef.current = onSaveBook;

  useEffect(() => {
    workingRef.current = workingBook;
  }, [workingBook]);

  /** 저장하지 않은 고친 내용이 있으면 바로 저장 (책 바꾸기·화면 떠나기 전) */
  const flushPendingSave = () => {
    const pending = workingRef.current;
    if (pending && pending !== savedSnapshotRef.current) {
      savedSnapshotRef.current = pending;
      void onSaveBookRef.current(pending).catch(() => {
        // 실패 알림은 스토어가 이미 띄움
      });
    }
  };

  useEffect(() => {
    if (activeSourceBook) {
      if (workingRef.current && workingRef.current.id !== activeSourceBook.id) {
        flushPendingSave();
      }
      savedSnapshotRef.current = activeSourceBook;
      workingRef.current = activeSourceBook;
      setWorkingBook(activeSourceBook);
      setPageIdx(0);
      setCoaching(null);
      setOpenModal(null);
      setInfoOpen(false);
      setShowArt(null);
      stopSpeaking();
      setIsSpeakingPage(false);
    }
  }, [activeSourceBook?.id]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      flushPendingSave();
    };
  }, []);

  // 서버 저장: 다른 기기에서 고친 새 판이 이 책으로 들어오면
  // - 여기서 고치는 중이 아니면 → 새 판으로 바꿔 보여 준다 (옛 원고로 덮어쓰지 않게)
  // - 고치는 중이면 → 내 글은 그대로 두고, 받은 글을 '다른 기기에서 고친 판'으로 판본에 남긴다
  useEffect(
    () =>
      subscribeRemoteBooks((remote) => {
        const current = workingRef.current;
        if (!current || current.id !== remote.id) return;
        if (current === savedSnapshotRef.current) {
          savedSnapshotRef.current = remote;
          workingRef.current = remote;
          setWorkingBook(remote);
          setPageIdx((idx) => Math.min(idx, Math.max(0, remote.pages.length - 1)));
        } else {
          const merged = keepOtherVersion(current, remote);
          workingRef.current = merged;
          setWorkingBook(merged);
        }
      }),
    []
  );

  /**
   * 원고를 저장한다. 저장하는 동안 더 고친 내용이 있으면 그 내용은 그대로 두고
   * 저장 시각만 반영한다 (덮어쓰기 방지).
   */
  const persistBook = async (book: StoryBook): Promise<StoryBook> => {
    const saved = await onSaveBook(book);
    if (workingRef.current === book) {
      workingRef.current = saved;
      savedSnapshotRef.current = saved;
    }
    setWorkingBook((prev) => {
      if (!prev || prev.id !== saved.id) return prev;
      if (prev === book) {
        savedSnapshotRef.current = saved;
        return saved;
      }
      return { ...prev, updatedAt: saved.updatedAt };
    });
    return saved;
  };

  // 고친 뒤 1.5초 동안 더 고치지 않으면 자동 저장
  useEffect(() => {
    if (!workingBook || workingBook === savedSnapshotRef.current) return;
    const timer = window.setTimeout(() => {
      persistBook(workingBook).catch(() => {
        // 실패 알림은 스토어가 이미 띄움
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [workingBook]);

  /** 그림 주소만 최신 원고에 끼워 넣고 저장 (그 사이 고친 본문 보존) */
  const applyPageImage = async (
    bookId: string,
    pageId: string,
    url: string,
    kind?: 'rough' | 'final'
  ): Promise<boolean> => {
    const latest = workingRef.current;
    if (!latest || latest.id !== bookId || !latest.pages.some((p) => p.id === pageId)) {
      return false;
    }
    const next: StoryBook = {
      ...latest,
      pages: latest.pages.map((p) =>
        p.id === pageId ? { ...p, imageUrl: url, isSketch: false, imageKind: kind ?? p.imageKind } : p
      ),
      coverImageUrl: latest.coverImageUrl || url,
    };
    workingRef.current = next;
    setWorkingBook(next);
    await persistBook(next);
    return true;
  };

  const currentPage: StoryPage | null =
    workingBook && workingBook.pages[pageIdx]
      ? workingBook.pages[pageIdx]
      : null;

  const rhythmReport = useMemo(() => {
    if (!workingBook || !currentPage) return null;
    return analyzeStoryRhythm(currentPage.text, workingBook.ageGroup);
  }, [currentPage, workingBook]);

  // 원고지 매수 (200자 원고지 기준)
  const pagePaper = useMemo(
    () => (currentPage ? countManuscriptPaper(currentPage.text) : null),
    [currentPage]
  );
  const bookPaper = useMemo(
    () =>
      workingBook
        ? countManuscriptPaper(workingBook.pages.map((p) => p.text).join('\n'))
        : null,
    [workingBook]
  );
  const aiPageCount = workingBook
    ? workingBook.pages.filter((p) => p.aiAssisted).length
    : 0;

  const linkedChars = useMemo(() => {
    if (!workingBook) return [];
    return characters.filter((c) => workingBook.characterIds.includes(c.id));
  }, [characters, workingBook]);

  const linkedWorlds = useMemo(() => {
    if (!workingBook) return [];
    return worlds.filter((w) => workingBook.worldIds.includes(w.id));
  }, [workingBook, worlds]);

  const createBlankBook = async () => {
    const now = new Date().toISOString();
    const fresh: StoryBook = {
      id: `book-${Date.now()}`,
      title: '나의 새 동화책',
      subtitle: '따뜻한 마음을 담은 이야기',
      authorName: settings.authorName,
      ageGroup: settings.defaultAgeGroup,
      artStyle: settings.defaultArtStyle,
      theme: '작은 용기와 다정함',
      moral: '마음을 열면 세상이 반짝여요',
      characterIds: [],
      worldIds: [],
      characterBiblePrompt:
        ART_STYLE_PRESETS.find((s) => s.id === settings.defaultArtStyle)
          ?.promptPrefix ?? 'Warm storybook illustration',
      dedication: '이 이야기를 사랑하는 아이에게 바칩니다.',
      pages: [
        {
          id: `page-${Date.now()}-1`,
          pageNumber: 1,
          text: '햇살이 노크를 하던 어느 아침, 작은 창문 너머로 반가운 바람이 불어왔어요.',
          sceneDescription: '아침 햇살이 비치는 작은 창문과 바람이 흔드는 커튼',
          imagePrompt: 'Warm sunlit cozy bedroom window with gentle morning breeze',
          narrationNote: '아침 햇살처럼 포근하고 밝은 톤으로 시작해 보세요.',
        },
      ],
      createdAt: now,
      updatedAt: now,
      isSample: false,
    };
    flushPendingSave();
    const saved = await onSaveBook(fresh);
    savedSnapshotRef.current = saved;
    workingRef.current = saved;
    setWorkingBook(saved);
    onSelectBookId(saved.id);
    setPageIdx(0);
    onNotify('새 원고지를 펼쳤어요!');
  };

  if (!workingBook || !currentPage) {
    return (
      <div className="atelier-card rounded-3xl p-12 text-center space-y-4">
        <p className="font-serif-book text-xl text-[#2F2822]">
          아직 작업 중인 동화가 없어요.
        </p>
        <button
          type="button"
          onClick={() => void createBlankBook()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#D97757] text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>새 원고지 열기</span>
        </button>
      </div>
    );
  }

  const updateCurrentPage = (patch: Partial<StoryPage>) => {
    setWorkingBook((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        pages: prev.pages.map((p, idx) =>
          idx === pageIdx ? { ...p, ...patch } : p
        ),
      };
    });
  };

  const handleSaveChanges = async () => {
    const saved = await persistBook(workingRef.current ?? workingBook);
    onNotify(`《${saved.title}》 원고를 저장했어요.`);
  };

  const handleAddPage = async () => {
    const nextNum = workingBook.pages.length + 1;
    const added: StoryPage = {
      id: `page-${Date.now()}`,
      pageNumber: nextNum,
      text: '',
      sceneDescription: '',
      imagePrompt: '',
      narrationNote: '',
    };
    const nextBook = {
      ...workingBook,
      pages: [...workingBook.pages, added],
    };
    workingRef.current = nextBook;
    setWorkingBook(nextBook);
    setPageIdx(nextBook.pages.length - 1);
    await persistBook(nextBook);
  };

  const handleDeleteCurrentPage = async () => {
    if (workingBook.pages.length <= 1) return;
    const hasText = currentPage.text.trim().length > 0;
    if (
      !window.confirm(
        `${currentPage.pageNumber}쪽을 지울까요?${hasText ? '\n이 쪽에 쓴 글도 함께 사라져요. (지우기 전에 「판본 저장」을 해 두면 되살릴 수 있어요)' : ''}`
      )
    )
      return;
    const nextPages = workingBook.pages
      .filter((_, idx) => idx !== pageIdx)
      .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    const nextBook = { ...workingBook, pages: nextPages };
    workingRef.current = nextBook;
    setWorkingBook(nextBook);
    setPageIdx(Math.max(0, pageIdx - 1));
    await persistBook(nextBook);
  };

  const insertSnippetAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    const currentText = currentPage.text;
    if (!el) {
      updateCurrentPage({
        text: currentText ? `${currentText} ${snippet}` : snippet,
      });
      return;
    }
    const start = el.selectionStart ?? currentText.length;
    const end = el.selectionEnd ?? currentText.length;
    const prefix =
      start > 0 && !/\s$/.test(currentText.slice(0, start)) ? ' ' : '';
    const suffix =
      end < currentText.length && !/^\s/.test(currentText.slice(end)) ? ' ' : '';
    const nextText =
      currentText.slice(0, start) +
      prefix +
      snippet +
      suffix +
      currentText.slice(end);
    updateCurrentPage({ text: nextText });
    window.setTimeout(() => {
      el.focus();
      const pos = start + prefix.length + snippet.length;
      el.setSelectionRange(pos, pos);
    }, 10);
    onNotify(`‘${snippet}’ 표현을 원고에 넣었어요.`);
  };

  const handleRequestCoaching = async () => {
    if (!currentPage.text.trim()) {
      onNotify('코칭을 받을 본문을 한 줄 이상 적어 주세요.');
      return;
    }
    setWorkshopError(null);
    setCoachingBusy(true);
    setRightTab('coaching');
    try {
      const fullSummary = workingBook.pages
        .map((p) => `${p.pageNumber}쪽: ${p.text}`)
        .join('\n')
        .slice(0, 600);
      const res = await coachManuscript({
        bookTitle: workingBook.title,
        ageGroup: workingBook.ageGroup,
        pageText: currentPage.text,
        fullSummary,
        settings,
      });
      setCoaching(res);
      setRewriteUndo(null);
      onNotify('아동문학 수석 편집자의 코칭 리포트가 도착했어요!');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '코칭 요청 중 오류가 발생했어요.';
      setWorkshopError(msg);
      onNotify(msg);
    } finally {
      setCoachingBusy(false);
    }
  };

  const handleApplyRewrite = () => {
    if (!coaching?.rewriteSuggestion || !currentPage) return;
    setRewriteUndo({
      pageId: currentPage.id,
      text: currentPage.text,
      aiAssisted: currentPage.aiAssisted,
    });
    updateCurrentPage({ text: coaching.rewriteSuggestion, aiAssisted: true });
    onNotify('편집자 제안을 원고에 넣었어요. 마음에 안 들면 「되돌리기」를 누르세요.');
  };

  const handleUndoRewrite = () => {
    if (!rewriteUndo || !currentPage || rewriteUndo.pageId !== currentPage.id) return;
    updateCurrentPage({ text: rewriteUndo.text, aiAssisted: rewriteUndo.aiAssisted });
    setRewriteUndo(null);
    onNotify('제안을 넣기 전 원고로 되돌렸어요.');
  };

  const handleGeneratePageArt = async () => {
    setWorkshopError(null);
    setIllustBusy(true);
    const bookId = workingBook.id;
    const pageId = currentPage.id;
    const pageNumber = currentPage.pageNumber;
    try {
      // 그림 장면 메모 → (책 공통 인물 설명과 다른) 그림 지시문 → 본문 순, 구도 의견을 덧붙인다
      const ownPrompt =
        currentPage.imagePrompt.trim() && currentPage.imagePrompt.trim() !== workingBook.characterBiblePrompt.trim()
          ? currentPage.imagePrompt.trim()
          : '';
      const prompt = [
        currentPage.sceneDescription.trim() || ownPrompt || currentPage.text.trim().slice(0, 300),
        normalizeComposition(currentPage.composition).imageStory,
        compositionPrompt(normalizeComposition(currentPage.composition)),
      ]
        .filter(Boolean)
        .join(', ');
      const url = await generateIllustration({
        scenePrompt: prompt,
        characterBible: workingBook.characterBiblePrompt,
        style: workingBook.artStyle,
        settings,
      });
      const applied = await applyPageImage(bookId, pageId, url);
      if (applied) onNotify(`${pageNumber}쪽 그림을 그려 넣었어요.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '삽화 생성에 실패했어요.';
      setWorkshopError(msg);
      onNotify(msg);
    } finally {
      setIllustBusy(false);
    }
  };

  const handleUploadPageArt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const bookId = workingBook.id;
    const pageId = currentPage.id;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        try {
          const applied = await applyPageImage(bookId, pageId, reader.result);
          if (applied) onNotify('내 그림을 이 쪽에 넣었어요.');
        } catch (err) {
          setWorkshopError(err instanceof Error ? err.message : '그림을 넣지 못했어요.');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleSpeakPage = () => {
    if (isSpeakingPage) {
      stopSpeaking();
      setIsSpeakingPage(false);
      return;
    }
    if (!isSpeechSupported()) {
      onNotify('이 브라우저는 음성 낭독을 지원하지 않습니다.');
      return;
    }
    if (!currentPage.text.trim()) {
      onNotify('낭독할 본문이 비어 있어요.');
      return;
    }
    setIsSpeakingPage(true);
    speakSegments({
      text: currentPage.text,
      rate: settings.ttsRate,
      preset: settings.ttsVoicePreset,
      onEnd: () => setIsSpeakingPage(false),
      onError: (msg) => {
        setIsSpeakingPage(false);
        onNotify(msg);
      },
    });
  };

  const filteredExpressions = EXPRESSION_ITEMS.filter(
    (item) => item.category === treasureCat
  );

  const journeyStep = normalizeJourney(workingBook.journey).current;
  const isDirty = workingBook !== savedSnapshotRef.current;
  const savedLabel = isDirty ? '고친 내용 저장 중…' : `저장됨 · ${formatSavedAt(workingBook.updatedAt)}`;
  const artOpen = showArt ?? (journeyStep >= 6 || Boolean(currentPage.imageUrl && !currentPage.isSketch));
  const composition = normalizeComposition(currentPage.composition);

  const goToPage = (idx: number) => {
    stopSpeaking();
    setIsSpeakingPage(false);
    setPageIdx(idx);
    window.setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  const menuItem =
    'w-full min-h-11 px-4 flex items-center gap-2.5 text-left text-sm text-[#2F2822] hover:bg-[#FAF6EE] cursor-pointer disabled:opacity-40';
  const toolBtn = (on: boolean) =>
    `min-h-11 px-3 rounded-xl text-sm font-semibold cursor-pointer ${
      on ? 'bg-[#F3ECE0] text-[#2F2822]' : 'text-[#6B5E52] hover:bg-[#FAF6EE]'
    }`;
  const inputClass =
    'w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm text-[#2F2822] focus:outline-none focus:border-[#D97757]';

  const pageLabel = (p: StoryPage) =>
    p.imageUrl && !p.isSketch ? (p.imageKind === 'rough' ? '러프' : '그림') : '';

  return (
    <div className="space-y-4">
      {/* 위쪽 줄: 작품 선택 · 저장 · 그림책으로 보기 · 더보기 */}
      <div className="atelier-card rounded-2xl p-3 sm:p-4 flex items-center gap-2">
        <select
          value={workingBook.id}
          onChange={(e) => onSelectBookId(e.target.value)}
          className="flex-1 min-w-0 min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm font-semibold text-[#2F2822]"
          aria-label="작업할 동화책 고르기"
        >
          {books.map((b) => (
            <option key={b.id} value={b.id}>
              《{b.title}》
            </option>
          ))}
        </select>
        <span className="hidden md:block text-xs text-[#6B5E52] whitespace-nowrap" role="status">
          {savedLabel}
        </span>
        <button
          type="button"
          className={`${secondaryBtn} shrink-0 whitespace-nowrap px-3`}
          onClick={() => void handleSaveChanges()}
        >
          <Save className="w-4 h-4" />
          <span>
            <span className="hidden sm:inline">지금 </span>저장
          </span>
        </button>
        <button
          type="button"
          className={`${primaryBtn.replace('inline-flex', 'hidden sm:inline-flex')} whitespace-nowrap`}
          onClick={() => onOpenBook(workingBook)}
        >
          <BookOpen className="w-4 h-4" />
          그림책으로 보기
        </button>
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-label="더보기"
            className="w-11 h-11 inline-flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE] text-[#2F2822] cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {moreOpen && (
            <>
              <button
                type="button"
                aria-label="더보기 닫기"
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setMoreOpen(false)}
              />
              <div className="absolute right-0 top-full mt-2 z-50 w-64 atelier-card rounded-2xl py-2 shadow-lg">
                {(
                  [
                    ['그림책으로 보기', <BookOpen key="i" className="w-4 h-4" />, () => onOpenBook(workingBook), 'sm:hidden'],
                    ['작품 정보 (제목·나이)', <Info key="i" className="w-4 h-4" />, () => setInfoOpen((v) => !v), ''],
                    ['새 원고지 열기', <Plus key="i" className="w-4 h-4" />, () => void createBlankBook(), ''],
                    [
                      focusMode ? '집중 모드 끝내기' : '집중 모드 (원고지만 보기)',
                      focusMode ? <Minimize2 key="i" className="w-4 h-4" /> : <Maximize2 key="i" className="w-4 h-4" />,
                      () => setFocusMode((v) => !v),
                      '',
                    ],
                    [
                      `판본 저장·비교${workingBook.versions?.length ? ` (${workingBook.versions.length})` : ''}`,
                      <History key="i" className="w-4 h-4" />,
                      () => setOpenModal('versions'),
                      '',
                    ],
                    ['투고 원고 만들기 (A4)', <Send key="i" className="w-4 h-4" />, () => setOpenModal('submission'), ''],
                    ...(onPrintBook
                      ? [['더미북 PDF로 저장', <Printer key="i" className="w-4 h-4" />, () => onPrintBook(workingBook), ''] as const]
                      : []),
                    ['다른 기기로 옮기기', <ArrowLeftRight key="i" className="w-4 h-4" />, () => setOpenModal('transfer'), ''],
                  ] as const
                ).map(([label, icon, act, cls]) => (
                  <button
                    key={label}
                    type="button"
                    className={`${menuItem} ${cls}`}
                    onClick={() => {
                      setMoreOpen(false);
                      act();
                    }}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
                <div className="my-1 border-t border-[#EFE7DA]" />
                <button
                  type="button"
                  className={`${menuItem} text-[#B35638]`}
                  disabled={workingBook.pages.length <= 1}
                  onClick={() => {
                    setMoreOpen(false);
                    void handleDeleteCurrentPage();
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  지금 보는 {currentPage.pageNumber}쪽 지우기
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {openModal === 'submission' && (
        <SubmissionExportModal
          book={workingBook}
          onChangeSubmission={(info) =>
            setWorkingBook((prev) => (prev ? { ...prev, submission: info } : prev))
          }
          onClose={() => setOpenModal(null)}
          onNotify={onNotify}
          onOpenSubmissionLog={
            onNavigate
              ? () => {
                  setOpenModal(null);
                  onNavigate('submissions');
                }
              : undefined
          }
        />
      )}
      {openModal === 'versions' && (
        <VersionsModal
          book={workingBook}
          onUpdateBook={(next) => setWorkingBook(next)}
          onClose={() => setOpenModal(null)}
          onNotify={onNotify}
        />
      )}
      {openModal === 'transfer' && (
        <BookTransferModal
          book={workingBook}
          books={books}
          onImportBook={(b) => onSaveBook(b)}
          onClose={() => setOpenModal(null)}
          onNotify={onNotify}
        />
      )}

      {splitOpen && (
        <SplitPagesModal
          pages={workingBook.pages}
          initialIndex={pageIdx}
          ageGroup={workingBook.ageGroup}
          settings={settings}
          onApply={(index, chunks, scenes) => {
            const latest = workingRef.current ?? workingBook;
            const before = withStepSaved(latest, 4, '쪽 나누기 전 원고');
            const next = { ...before, pages: applySplit(before.pages, index, chunks, scenes) };
            workingRef.current = next;
            setWorkingBook(next);
            setSplitOpen(false);
            setPageIdx(index);
            void persistBook(next).then(() =>
              onNotify(`${chunks.length}쪽으로 나눴어요. 나누기 전 원고는 판본에 남겨 두었어요.`)
            );
          }}
          onClose={() => setSplitOpen(false)}
        />
      )}

      {/* 작품 정보 */}
      {infoOpen && (
        <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-4" aria-label="작품 정보">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-[#2F2822]">작품 정보</h3>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              aria-label="작품 정보 닫기"
              className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-sm text-[#6B5E52]">동화 제목</span>
              <input
                type="text"
                value={workingBook.title}
                onChange={(e) => setWorkingBook({ ...workingBook, title: e.target.value })}
                className={`${inputClass} font-serif-book font-bold`}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm text-[#6B5E52]">읽을 아이 나이</span>
              <select
                value={workingBook.ageGroup}
                onChange={(e) => setWorkingBook({ ...workingBook, ageGroup: e.target.value as AgeGroup })}
                className={inputClass}
              >
                {(Object.keys(AGE_GROUP_META) as AgeGroup[]).map((age) => (
                  <option key={age} value={age}>
                    {AGE_GROUP_META[age].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {workingBook.outlineNote && (
            <div className="rounded-xl bg-[#FAF6EE] p-3 space-y-2">
              <button
                type="button"
                onClick={() => setShowOutline((v) => !v)}
                className="w-full min-h-11 flex items-center justify-between text-sm font-semibold text-[#2F2822] cursor-pointer"
              >
                <span>졸업 작품 노트 (설계 메모)</span>
                <span className="text-[#6B5E52]">{showOutline ? '접기' : '펼치기'}</span>
              </button>
              {showOutline && (
                <p className="text-sm text-[#2F2822] leading-relaxed whitespace-pre-line max-h-80 overflow-y-auto">
                  {workingBook.outlineNote}
                </p>
              )}
            </div>
          )}
          {(linkedChars.length > 0 || linkedWorlds.length > 0) && (
            <div className="space-y-2">
              <span className="text-sm text-[#6B5E52]">나오는 캐릭터 · 배경</span>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {linkedChars.map((c) => (
                  <li key={c.id} className="rounded-xl bg-[#FAF6EE] p-3 text-sm">
                    <div className="font-bold text-[#2F2822]">{c.name}</div>
                    {c.catchphrase && <div className="text-[#6B5E52]">{c.catchphrase}</div>}
                  </li>
                ))}
                {linkedWorlds.map((w) => (
                  <li key={w.id} className="rounded-xl bg-[#FAF6EE] p-3 text-sm">
                    <div className="font-bold text-[#2F2822]">{w.name}</div>
                    {w.magicRule && <div className="text-[#6B5E52]">{w.magicRule}</div>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* 오류 안내 */}
      {workshopError && (
        <div
          className="rounded-2xl bg-[#F9EAE4] p-4 flex items-start justify-between gap-3 text-sm text-[#B35638]"
          role="alert"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="leading-relaxed">{workshopError}</p>
          </div>
          <button
            type="button"
            onClick={() => setWorkshopError(null)}
            className="w-11 h-11 -m-2 inline-flex items-center justify-center rounded-xl cursor-pointer"
            aria-label="오류 알림 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 7단계 길잡이 */}
      {!focusMode && (
        <JourneyPanel
          book={workingBook}
          settings={settings}
          onChangeBook={(next) => {
            workingRef.current = next;
            setWorkingBook(next);
          }}
          onSaveBook={async (next) => {
            workingRef.current = next;
            setWorkingBook(next);
            await persistBook(next);
          }}
          getLatestBook={() => workingRef.current}
          onSetPageImage={(pageId, url, kind) =>
            applyPageImage(workingRef.current?.id ?? workingBook.id, pageId, url, kind)
          }
          onGoToPage={goToPage}
          onOpenSubmission={() => setOpenModal('submission')}
          onOpenBook={() => onOpenBook(workingRef.current ?? workingBook)}
          onPrintBook={onPrintBook ? () => onPrintBook(workingRef.current ?? workingBook) : undefined}
          onOpenSubmissionLog={onNavigate ? () => onNavigate('submissions') : undefined}
          onNotify={onNotify}
        />
      )}

      {/* 쪽 목록 · 원고지 · 도움받기 */}
      <div
        className={`grid grid-cols-1 gap-4 items-start ${
          focusMode ? '' : helperOpen ? 'xl:grid-cols-[220px_1fr_320px]' : 'xl:grid-cols-[220px_1fr]'
        }`}
      >
        {!focusMode && (
          <aside className="hidden xl:block atelier-card rounded-2xl p-3 space-y-2" aria-label="쪽 목록">
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-bold text-[#2F2822]">쪽 목록 ({workingBook.pages.length})</span>
              <button
                type="button"
                onClick={() => void handleAddPage()}
                className="min-h-11 px-2 inline-flex items-center gap-1 text-sm font-semibold text-[#B35638] hover:underline cursor-pointer"
              >
                <Plus className="w-4 h-4" />쪽 추가
              </button>
            </div>
            <ol className="space-y-1 max-h-[560px] overflow-y-auto">
              {workingBook.pages.map((p, idx) => {
                const active = idx === pageIdx;
                const tag = pageLabel(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => goToPage(idx)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full text-left px-3 py-2 rounded-xl cursor-pointer ${
                        active ? 'bg-[#F9EAE4]' : 'hover:bg-[#FAF6EE]'
                      }`}
                    >
                      <span className="flex items-center justify-between text-sm font-bold text-[#2F2822]">
                        <span>{p.pageNumber}쪽</span>
                        {tag && <span className="text-xs font-semibold text-[#3C5B42]">{tag}</span>}
                      </span>
                      <span className="block text-xs text-[#6B5E52] truncate">{p.text.trim() || '빈 쪽'}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </aside>
        )}

        {/* 원고지 */}
        <section
          ref={editorRef}
          className={`atelier-card rounded-2xl p-4 sm:p-5 space-y-4 scroll-mt-20 ${
            focusMode ? 'max-w-3xl mx-auto w-full' : ''
          }`}
          aria-label="원고지"
        >
          {/* 휴대폰: 쪽 칩줄 */}
          {!focusMode && (
            <div className="xl:hidden flex gap-2 overflow-x-auto whitespace-nowrap pb-1" aria-label="쪽 고르기">
              {workingBook.pages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => goToPage(idx)}
                  aria-current={idx === pageIdx ? 'page' : undefined}
                  className={`shrink-0 min-h-11 min-w-11 px-3 rounded-xl text-sm font-semibold cursor-pointer ${
                    idx === pageIdx ? 'bg-[#F9EAE4] text-[#B35638]' : 'bg-[#FAF6EE] text-[#6B5E52]'
                  }`}
                >
                  {p.pageNumber}쪽
                </button>
              ))}
              <button
                type="button"
                onClick={() => void handleAddPage()}
                className="shrink-0 min-h-11 px-3 rounded-xl text-sm font-semibold text-[#B35638] cursor-pointer"
              >
                + 쪽
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-serif-book font-bold text-lg text-[#2F2822]">{currentPage.pageNumber}쪽</h3>
              {currentPage.aiAssisted && (
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#F0EDF6] text-[#675785]"
                  title="AI가 쓰거나 고친 문장이 들어 있어요. 투고 전에 직접 고쳐 쓰세요."
                >
                  AI 도움
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className={secondaryBtn} onClick={handleToggleSpeakPage}>
                {isSpeakingPage ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {isSpeakingPage ? '멈춤' : '들어보기'}
              </button>
              {!focusMode && (
                <button
                  type="button"
                  className={helperOpen ? primaryBtn : secondaryBtn}
                  onClick={() => setHelperOpen((v) => !v)}
                  aria-expanded={helperOpen}
                >
                  <Sparkles className="w-4 h-4" />
                  도움받기
                </button>
              )}
            </div>
          </div>

          {/* AI 초안 참고 글 */}
          {currentPage.referenceText && (
            <div className="rounded-xl bg-[#F0EDF6] p-3 space-y-2">
              <button
                type="button"
                onClick={() => setShowReference((v) => !v)}
                className="w-full min-h-11 flex items-center justify-between gap-2 text-sm font-semibold text-[#675785] cursor-pointer"
                aria-expanded={showReference}
              >
                <span>AI 초안 (참고용) — 보고 내 말로 바꿔 써요</span>
                <span>{showReference ? '접기' : '펼치기'}</span>
              </button>
              {showReference && (
                <>
                  <p className="font-serif-book text-base text-[#2F2822] leading-relaxed whitespace-pre-line">
                    {currentPage.referenceText}
                  </p>
                  {!currentPage.text.trim() && (
                    <button
                      type="button"
                      onClick={() => updateCurrentPage({ text: currentPage.referenceText ?? '', aiAssisted: true })}
                      className={secondaryBtn}
                    >
                      AI 글을 가져와서 고쳐 쓰기
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={focusMode ? 14 : 9}
            value={currentPage.text}
            onChange={(e) => updateCurrentPage({ text: e.target.value })}
            placeholder={
              currentPage.referenceText
                ? '위 AI 초안을 보며, 이 쪽 이야기를 내 문장으로 써 보세요…'
                : '아이에게 들려줄 이야기를 적어 보세요. 길게 써도 괜찮아요 — 나중에 길잡이 4단계에서 쪽을 나눌 수 있어요.'
            }
            aria-label={`${currentPage.pageNumber}쪽 원고`}
            className="w-full manuscript-paper rounded-xl border border-[#E8DFD1] px-4 py-3 font-serif-book text-base sm:text-lg text-[#2F2822] focus:outline-none focus:border-[#D97757]"
          />

          {pagePaper && bookPaper && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B5E52]">
              <span>
                이 쪽 <strong className="text-[#2F2822]">{pagePaper.charCount}자</strong>
              </span>
              <span>
                책 전체 <strong className="text-[#2F2822]">{bookPaper.charCount}자</strong> · 원고지 약{' '}
                <strong className="text-[#2F2822]">{bookPaper.sheets}매</strong>
              </span>
              {aiPageCount > 0 && <span className="text-[#675785]">AI 도움 {aiPageCount}쪽</span>}
              <span className="ml-auto" role="status">
                {savedLabel}
              </span>
            </p>
          )}

          {/* 한 쪽에 길게 썼으면 장면 나누기를 권한다 */}
          {!focusMode && currentPage.text.replace(/\s/g, '').length >= 250 && (
            <div className="rounded-xl bg-[#FCF4DF] p-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[#2F2822]">
                이 쪽 글이 길어요. 그림책은 한 장면에 짧은 글이 들어가요. AI가 장면이 바뀌는 곳을 찾아 쪽을 나눠 줄 수 있어요
                (글은 그대로).
              </p>
              <button type="button" className={secondaryBtn} onClick={() => setSplitOpen(true)}>
                <Sparkles className="w-4 h-4" />
                AI로 장면 나누기
              </button>
            </div>
          )}

          {/* 원고지 아래 도구: 쪽 메모 · 읽기 점검 · 그림 */}
          <div className="flex flex-wrap gap-1 border-t border-[#EFE7DA] pt-3">
            <button
              type="button"
              className={toolBtn(showMemo)}
              onClick={() => setShowMemo((v) => !v)}
              aria-expanded={showMemo}
            >
              쪽 메모
            </button>
            {rhythmReport && (
              <button
                type="button"
                className={toolBtn(showRhythm)}
                onClick={() => setShowRhythm((v) => !v)}
                aria-expanded={showRhythm}
              >
                읽기 자동 점검 · {rhythmReport.scoreLabel}
              </button>
            )}
            <button
              type="button"
              className={toolBtn(artOpen)}
              onClick={() => setShowArt(!artOpen)}
              aria-expanded={artOpen}
            >
              이 쪽 그림
            </button>
          </div>

          {showMemo && (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-sm text-[#6B5E52]">그림 장면 메모 (누가 어디서 무엇을)</span>
                <input
                  type="text"
                  value={currentPage.sceneDescription}
                  onChange={(e) => updateCurrentPage({ sceneDescription: e.target.value })}
                  placeholder="예: 비 오는 골목, 우산 없는 다람쥐가 처마 밑에 웅크려 있다"
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm text-[#6B5E52]">읽어 주기 메모</span>
                <input
                  type="text"
                  value={currentPage.narrationNote}
                  onChange={(e) => updateCurrentPage({ narrationNote: e.target.value })}
                  placeholder="예: 속삭이듯 천천히 읽어 주세요"
                  className={inputClass}
                />
              </label>
              {(composition.shot || composition.textPlace || composition.imageStory) && (
                <p className="text-sm text-[#6B5E52]">
                  구도: {[SHOT_LABELS[composition.shot], TEXT_PLACE_LABELS[composition.textPlace], composition.imageStory]
                    .filter((v) => v && v !== '정하지 않음')
                    .join(' · ')}
                  {composition.pageTurn ? ' · 넘김' : ''}
                </p>
              )}
            </div>
          )}

          {showRhythm && rhythmReport && (
            <div className="rounded-xl bg-[#FAF6EE] p-3 space-y-2">
              <p className="text-xs text-[#6B5E52]">
                규칙으로 바로 재는 간단한 점검이에요. 자세한 평과 첨삭은 위 길잡이 2·3단계에서 받아요.
              </p>
              <p className="text-sm text-[#2F2822]">
                평균 문장 {rhythmReport.avgCharsPerSentence}자 (권장 {rhythmReport.recommendedMaxChars}자 안) · 읽는 데 약{' '}
                {rhythmReport.estimatedReadSeconds}초 · 소리·모양 흉내말 {rhythmReport.detectedMimeticWords.length}개
              </p>
              <p className="text-sm text-[#6B5E52] leading-relaxed">{rhythmReport.summaryMessage}</p>
              {rhythmReport.sentences
                .filter((s) => s.isTooLong)
                .slice(0, 3)
                .map((s, i) => (
                  <p key={`long-${i}`} className="text-sm text-[#2F2822] border-l-4 border-[#EED9A1] pl-3">
                    “{s.text.slice(0, 24)}…” ({s.charCount}자) → {s.suggestion}
                  </p>
                ))}
            </div>
          )}

          {artOpen && (
            <div className="space-y-3">
              {currentPage.imageUrl ? (
                <div className="relative aspect-[4/3] max-h-64 w-full rounded-xl overflow-hidden bg-[#FAF6EE]">
                  <img
                    src={currentPage.imageUrl}
                    alt={`${currentPage.pageNumber}쪽 그림`}
                    className="w-full h-full object-cover"
                  />
                  {(currentPage.isSketch || currentPage.imageKind === 'rough') && (
                    <span className="absolute left-2 top-2 rounded-full bg-[#FFFDF9] px-2 py-0.5 text-xs font-bold text-[#6B5E52]">
                      {currentPage.isSketch ? '임시 스케치' : '러프'}
                    </span>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF6EE] p-4 text-sm text-[#6B5E52]">
                  아직 그림이 없어요. 그림은 보통 길잡이 6단계(러프 더미북)에서 한꺼번에 그려요.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={secondaryBtn}
                  onClick={() => void handleGeneratePageArt()}
                  disabled={illustBusy}
                >
                  {illustBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  {illustBusy ? '그리는 중…' : '이 장면 그리기'}
                </button>
                <label className={secondaryBtn}>
                  <ImagePlus className="w-4 h-4" />내 그림 넣기
                  <input type="file" accept="image/*" onChange={handleUploadPageArt} className="hidden" />
                </label>
              </div>
            </div>
          )}
        </section>

        {/* 도움받기: PC는 오른쪽 서랍, 휴대폰은 아래에서 올라오는 판 */}
        {helperOpen && !focusMode && (
          <>
            <button
              type="button"
              aria-label="도움받기 닫기"
              className="xl:hidden fixed inset-0 z-40 bg-black/30 cursor-default"
              onClick={() => setHelperOpen(false)}
            />
            <aside
              className="fixed inset-x-0 bottom-0 z-50 max-h-[80vh] rounded-t-3xl xl:static xl:z-auto xl:max-h-none xl:rounded-2xl atelier-card flex flex-col overflow-hidden"
              aria-label="도움받기"
            >
              <div className="flex items-center gap-1 border-b border-[#EFE7DA] px-2 pt-2">
                {(
                  [
                    { id: 'coaching', label: '이 쪽 코칭' },
                    { id: 'treasure', label: '좋은 표현' },
                    { id: 'checklist', label: '다듬기 10가지' },
                  ] as { id: RightTab; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id)}
                    aria-pressed={rightTab === t.id}
                    className={`flex-1 min-h-11 text-sm font-bold whitespace-nowrap border-b-2 cursor-pointer ${
                      rightTab === t.id ? 'border-[#D97757] text-[#B35638]' : 'border-transparent text-[#6B5E52]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setHelperOpen(false)}
                  aria-label="도움받기 닫기"
                  className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-xl text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto xl:max-h-[720px] space-y-4 safe-bottom">
                {rightTab === 'coaching' && (
                  <div className="space-y-4">
                    <p className="text-sm text-[#6B5E52]">
                      지금 쓰는 {currentPage.pageNumber}쪽만 편집자가 읽고 바로 조언해요. 원고 전체 평은 길잡이 2단계에서 받아요.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleRequestCoaching()}
                      disabled={coachingBusy}
                      className={`${primaryBtn} w-full`}
                    >
                      {coachingBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      {coachingBusy ? '편집자가 읽고 있어요…' : `${currentPage.pageNumber}쪽 코칭 받기`}
                    </button>

                    {coaching && (
                      <div className="space-y-4">
                        <p className="text-base text-[#2F2822] leading-relaxed">{coaching.overallComment}</p>
                        <div className="space-y-1.5">
                          {SCORE_LABELS.map((item) => {
                            const val = coaching.scores[item.key];
                            return (
                              <div key={item.key} className="flex items-center gap-2 text-xs">
                                <span className="w-20 text-[#6B5E52]">{item.label}</span>
                                <div className="flex-1 h-2 rounded-full bg-[#EFE7DA] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#7DA386]"
                                    style={{ width: `${(val / 5) * 100}%` }}
                                  />
                                </div>
                                <span className="w-8 text-right font-bold text-[#2F2822]">{val}/5</span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="space-y-1.5">
                          <h4 className="text-sm font-bold text-[#3C5B42]">좋은 점</h4>
                          <ul className="space-y-1 text-sm text-[#2F2822]">
                            {coaching.strengths.map((s, i) => (
                              <li key={`str-${i}`}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-1.5">
                          <h4 className="text-sm font-bold text-[#8A6719]">더 좋아질 점</h4>
                          <ul className="space-y-1 text-sm text-[#2F2822]">
                            {coaching.improvements.map((s, i) => (
                              <li key={`imp-${i}`}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-xl bg-[#FAF6EE] p-3 space-y-2">
                          <h4 className="text-sm font-bold text-[#2F2822]">편집자의 고쳐 쓰기 예시</h4>
                          <p className="font-serif-book text-base text-[#2F2822] leading-relaxed whitespace-pre-line">
                            {coaching.rewriteSuggestion}
                          </p>
                          <p className="text-xs text-[#6B5E52]">
                            예시는 참고용이에요. 투고 원고는 직접 고쳐 쓴 글이어야 해요.
                          </p>
                          {rewriteUndo && rewriteUndo.pageId === currentPage.id ? (
                            <button type="button" onClick={handleUndoRewrite} className={`${secondaryBtn} w-full`}>
                              되돌리기 (넣기 전 원고로)
                            </button>
                          ) : (
                            <button type="button" onClick={handleApplyRewrite} className={`${secondaryBtn} w-full`}>
                              이 예시를 원고에 넣기 (되돌릴 수 있어요)
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {rightTab === 'checklist' && (
                  <ul className="space-y-2">
                    {REVISION_CHECKLIST.map((item) => {
                      const checked = Boolean(checkedIds[item.id]);
                      return (
                        <li key={item.id}>
                          <label
                            className={`flex items-start gap-3 rounded-xl p-3 cursor-pointer ${
                              checked ? 'bg-[#EAF1EB]' : 'bg-[#FAF6EE]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => setCheckedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))}
                              className="mt-0.5 w-5 h-5 shrink-0 accent-[#6E8B74]"
                            />
                            <span className="space-y-0.5">
                              <span className="block text-sm font-bold text-[#2F2822]">{item.title}</span>
                              <span className="block text-xs text-[#6B5E52] leading-relaxed">{item.description}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {rightTab === 'treasure' && (
                  <div className="space-y-3">
                    <p className="text-sm text-[#6B5E52]">누르면 원고지의 글자 쓰던 자리에 들어가요.</p>
                    <div className="flex gap-1.5 overflow-x-auto whitespace-nowrap pb-1">
                      {TREASURE_TABS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTreasureCat(t.id)}
                          aria-pressed={treasureCat === t.id}
                          className={`shrink-0 min-h-11 px-3 rounded-xl text-sm font-semibold cursor-pointer ${
                            treasureCat === t.id ? 'bg-[#F9EAE4] text-[#B35638]' : 'bg-[#FAF6EE] text-[#6B5E52]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <ul className="space-y-2">
                      {(treasureCat === 'verbs'
                        ? SPEECH_VERBS.map((v) => ({ key: v.verb, head: v.verb, insert: v.verb, sub: v.nuance, ex: v.example }))
                        : treasureCat === 'formulas'
                        ? [...STORY_OPENERS.map((o) => ({ ...o, kind: '첫 문장' })), ...STORY_CLOSERS.map((c) => ({ ...c, kind: '끝 문장' }))].map(
                            (o) => ({ key: o.label, head: `${o.kind} · ${o.label}`, insert: o.example, sub: o.pattern, ex: o.example })
                          )
                        : filteredExpressions.map((e) => ({ key: e.word, head: e.word, insert: e.word, sub: e.meaning, ex: e.example }))
                      ).map((it) => (
                        <li key={it.key}>
                          <button
                            type="button"
                            onClick={() => insertSnippetAtCursor(it.insert)}
                            className="w-full text-left rounded-xl bg-[#FAF6EE] hover:bg-[#F3ECE0] p-3 cursor-pointer"
                          >
                            <span className="block text-sm font-bold text-[#B35638]">{it.head}</span>
                            <span className="block text-xs text-[#6B5E52] mt-0.5">{it.sub}</span>
                            <span className="block font-serif-book text-sm text-[#2F2822] mt-1">예: {it.ex}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
