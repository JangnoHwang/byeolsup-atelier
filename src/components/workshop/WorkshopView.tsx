import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  BookOpen,
  ClipboardList,
  History,
  Send,
  CheckSquare,
  Feather,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquareHeart,
  Minimize2,
  Pause,
  Play,
  Plus,
  Save,
  Sparkles,
  Square,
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
import {
  coachManuscript,
  diagnoseManuscript,
  generateIllustration,
} from '../../services/aiService';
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
  ManuscriptDiagnosis,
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
}

type RightTab = 'coaching' | 'diagnosis' | 'checklist' | 'treasure';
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
  const [showReference, setShowReference] = useState(true);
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
  const [diagnosis, setDiagnosis] = useState<ManuscriptDiagnosis | null>(null);
  const [diagnosisBusy, setDiagnosisBusy] = useState(false);
  const [showOutline, setShowOutline] = useState(false);
  const [mobilePane, setMobilePane] = useState<'editor' | 'pages' | 'assistant'>(
    'editor'
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
      setDiagnosis(null);
      setOpenModal(null);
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
  const applyPageImage = async (bookId: string, pageId: string, url: string): Promise<boolean> => {
    const latest = workingRef.current;
    if (!latest || latest.id !== bookId || !latest.pages.some((p) => p.id === pageId)) {
      return false;
    }
    const next: StoryBook = {
      ...latest,
      pages: latest.pages.map((p) => (p.id === pageId ? { ...p, imageUrl: url, isSketch: false } : p)),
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
    const saved = await persistBook(workingBook);
    onNotify(`《${saved.title}》 원고를 저장했어요!`);
  };

  const handleAddPage = async () => {
    const nextNum = workingBook.pages.length + 1;
    const added: StoryPage = {
      id: `page-${Date.now()}`,
      pageNumber: nextNum,
      text: '',
      sceneDescription: '',
      imagePrompt: workingBook.characterBiblePrompt,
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

  const handleDiagnose = async () => {
    setWorkshopError(null);
    setDiagnosisBusy(true);
    setRightTab('diagnosis');
    try {
      const res = await diagnoseManuscript({ book: workingBook, settings });
      setDiagnosis(res);
      onNotify('원고 전체 진단이 나왔어요.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '진단 중 문제가 생겼어요.';
      setWorkshopError(msg);
      onNotify(msg);
    } finally {
      setDiagnosisBusy(false);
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
      const prompt =
        currentPage.imagePrompt.trim() ||
        currentPage.sceneDescription.trim() ||
        currentPage.text.trim();
      const url = await generateIllustration({
        scenePrompt: prompt,
        characterBible: workingBook.characterBiblePrompt,
        style: workingBook.artStyle,
        settings,
      });
      const applied = await applyPageImage(bookId, pageId, url);
      if (applied) onNotify(`${pageNumber}쪽 삽화를 그려 넣었어요!`);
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
          if (applied) onNotify('업로드한 그림을 페이지에 적용했어요!');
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

  return (
    <div className="space-y-5">
      {/* 상단 작품 선택 & 액션 바 */}
      <div className="atelier-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <select
            value={workingBook.id}
            onChange={(e) => onSelectBookId(e.target.value)}
            className="rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-sm font-semibold text-[#2F2822] max-w-[280px]"
            aria-label="작업할 동화책 선택"
          >
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                《{b.title}》 ({(AGE_GROUP_META[b.ageGroup] ?? AGE_GROUP_META.kindergarten).label})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void createBlankBook()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE] text-xs font-semibold text-[#2F2822] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>빈 원고지 새로 쓰기</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              focusMode
                ? 'bg-[#2F2822] border-[#2F2822] text-white'
                : 'bg-[#FAF6EE] border-[#E8DFD1] text-[#2F2822]'
            }`}
          >
            {focusMode ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span>{focusMode ? '전체 도구 보기' : '집중 집필 모드'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveChanges()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>원고 저장</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenBook(workingBook)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>그림책으로 보기</span>
          </button>
        </div>

        {/* 투고·판본·옮기기 */}
        <div className="w-full flex flex-wrap items-center gap-2 pt-3 border-t border-[#EFE7DA]">
          <button
            type="button"
            onClick={() => setOpenModal('submission')}
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-[#ECCAC0] bg-[#F9EAE4]/70 hover:bg-[#F9EAE4] text-[#B35638] text-xs font-semibold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>투고 원고 만들기 (A4)</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenModal('versions')}
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-[#C9DEC9] bg-[#EAF1EB]/60 hover:bg-[#EAF1EB] text-[#3C5B42] text-xs font-semibold cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>판본 저장·비교{workingBook.versions?.length ? ` (${workingBook.versions.length})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDiagnose()}
            disabled={diagnosisBusy}
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-[#2F2822] text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{diagnosisBusy ? '원고 전체를 읽는 중...' : '원고 전체 진단'}</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenModal('transfer')}
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-[#DDD5EB] bg-[#F0EDF6]/60 hover:bg-[#F0EDF6] text-[#675785] text-xs font-semibold cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>다른 기기로 옮기기</span>
          </button>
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

      {/* 상세 오류 안내 배너 */}
      {workshopError && (
        <div className="rounded-2xl bg-[#F9EAE4] border border-[#D97757] p-4 flex items-start justify-between gap-3 text-xs sm:text-sm text-[#B35638]">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{workshopError}</p>
          </div>
          <button
            type="button"
            onClick={() => setWorkshopError(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="오류 알림 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 모바일 전용 3단 전환 세그먼트 */}
      {!focusMode && (
        <div className="xl:hidden grid grid-cols-3 gap-1.5 rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-1.5">
          {(
            [
              { id: 'editor', label: '원고지 · 리듬' },
              { id: 'pages', label: `장면 (${workingBook.pages.length}쪽)` },
              { id: 'assistant', label: '편집자 · 보물' },
            ] as const
          ).map((pane) => (
            <button
              key={pane.id}
              type="button"
              onClick={() => setMobilePane(pane.id)}
              className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                mobilePane === pane.id
                  ? 'bg-[#D97757] text-white'
                  : 'text-[#6B5E52]'
              }`}
            >
              {pane.label}
            </button>
          ))}
        </div>
      )}

      {/* 3단 집필실 그리드 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 좌측: 책 정보 & 장면 페이지 목차 */}
        {!focusMode && (
          <aside
            className={`${
              mobilePane === 'pages' ? 'block' : 'hidden xl:block'
            } xl:col-span-3 atelier-card rounded-3xl p-4 space-y-4`}
          >
            <div className="space-y-2 border-b border-[#EFE7DA] pb-4">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#6B5E52]">
                  동화 제목
                </span>
                <input
                  type="text"
                  value={workingBook.title}
                  onChange={(e) =>
                    setWorkingBook({ ...workingBook, title: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-2.5 py-1.5 text-sm font-serif-book font-bold text-[#2F2822]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#6B5E52]">
                  대상 연령
                </span>
                <select
                  value={workingBook.ageGroup}
                  onChange={(e) =>
                    setWorkingBook({
                      ...workingBook,
                      ageGroup: e.target.value as AgeGroup,
                    })
                  }
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-2.5 py-1.5 text-xs text-[#2F2822]"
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
              <div className="rounded-2xl border border-[#EED9A1] bg-[#FCF4DF]/60 p-3 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowOutline((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-bold text-[#8A6719] cursor-pointer"
                >
                  <span>졸업 작품 노트 (설계 메모)</span>
                  <span>{showOutline ? '접기' : '펼치기'}</span>
                </button>
                {showOutline && (
                  <p className="text-[11px] text-[#2F2822] leading-relaxed whitespace-pre-line max-h-[320px] overflow-y-auto">
                    {workingBook.outlineNote}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#2F2822]">
                  장면 목록 ({workingBook.pages.length}쪽)
                </span>
                <button
                  type="button"
                  onClick={() => void handleAddPage()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#D97757] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>쪽 추가</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                {workingBook.pages.map((p, idx) => {
                  const active = idx === pageIdx;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        stopSpeaking();
                        setIsSpeakingPage(false);
                        setPageIdx(idx);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#F9EAE4] border-[#D97757]'
                          : 'bg-[#FAF6EE]/70 border-transparent hover:border-[#E8DFD1]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#2F2822]">
                        <span>{p.pageNumber}쪽</span>
                        {p.imageUrl && (
                          <span className="text-[10px] text-[#6E8B74]">삽화 있음</span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B5E52] line-clamp-1 mt-0.5">
                        {p.text || '비어 있는 페이지'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 연결 캐릭터/세계관 미니 카드 */}
            {(linkedChars.length > 0 || linkedWorlds.length > 0) && (
              <div className="pt-3 border-t border-[#EFE7DA] space-y-2">
                <span className="text-[11px] font-bold text-[#6B5E52]">
                  출연 캐릭터 · 배경 메모
                </span>
                {linkedChars.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#FAF6EE] border border-[#E8DFD1] p-2.5 text-[11px]"
                  >
                    <div className="font-bold text-[#2F2822]">{c.name}</div>
                    {c.catchphrase && (
                      <div className="text-[#6B5E52] italic mt-0.5">
                        {c.catchphrase}
                      </div>
                    )}
                  </div>
                ))}
                {linkedWorlds.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl bg-[#EAF1EB]/60 border border-[#C9DEC9] p-2.5 text-[11px]"
                  >
                    <div className="font-bold text-[#3C5B42]">{w.name}</div>
                    {w.magicRule && (
                      <div className="text-[#44634A] mt-0.5">{w.magicRule}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* 중앙: 원고지 에디터 + 삽화 + 실시간 리듬 HUD */}
        <section
          className={`${
            focusMode
              ? 'xl:col-span-12 max-w-4xl mx-auto w-full'
              : `${mobilePane === 'editor' ? 'block' : 'hidden xl:block'} xl:col-span-5`
          } space-y-5`}
        >
          <div className="atelier-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Feather className="w-4 h-4 text-[#D97757]" />
                <h3 className="font-serif-book font-bold text-lg text-[#2F2822]">
                  {currentPage.pageNumber}쪽 원고지
                </h3>
                {currentPage.aiAssisted && (
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F3ECFA] text-[#6B4A8A]"
                    title="AI가 쓰거나 고친 문장이 들어 있어요. 투고 전에 직접 고쳐 쓰세요."
                  >
                    AI 도움
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleSpeakPage}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    isSpeakingPage
                      ? 'bg-[#6E8B74] text-white'
                      : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#2F2822]'
                  }`}
                >
                  {isSpeakingPage ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>멈춤</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>이 쪽 들어보기</span>
                    </>
                  )}
                </button>
                {isSpeakingPage && (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setIsSpeakingPage(false);
                    }}
                    className="p-1.5 rounded-lg border border-[#E8DFD1] text-[#6B5E52] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                  </button>
                )}
                {workingBook.pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCurrentPage()}
                    className="p-1.5 rounded-lg border border-[#E8DFD1] text-[#B35638] hover:bg-[#F9EAE4] cursor-pointer"
                    aria-label="현재 쪽 삭제"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* AI 초안 참고 글 (내 글로 다시 쓰기) */}
            {currentPage.referenceText && (
              <div className="rounded-2xl border border-dashed border-[#C9B8DC] bg-[#F7F3FB] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#6B4A8A]">
                    AI 초안 (참고용) — 보고 내 말로 바꿔 써 보세요
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowReference((v) => !v)}
                    className="min-h-9 px-2.5 rounded-lg text-xs font-semibold text-[#6B4A8A] hover:bg-[#EDE4F6] cursor-pointer"
                  >
                    {showReference ? '접기' : '펼치기'}
                  </button>
                </div>
                {showReference && (
                  <>
                    <p className="font-serif-book text-sm text-[#5C5266] leading-relaxed whitespace-pre-line">
                      {currentPage.referenceText}
                    </p>
                    <p className="text-[11px] text-[#7A6B88] leading-relaxed">
                      힌트: 주인공의 행동이나 소리 하나를 내 경험에서 가져와 바꿔 보세요. 막히면
                      한 문장만 먼저 써도 괜찮아요.
                    </p>
                    {!currentPage.text.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentPage({
                            text: currentPage.referenceText ?? '',
                            aiAssisted: true,
                          })
                        }
                        className="min-h-9 px-3 rounded-lg border border-[#C9B8DC] text-xs font-semibold text-[#6B4A8A] hover:bg-[#EDE4F6] cursor-pointer"
                      >
                        AI 글을 가져와서 고쳐 쓰기
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 원고지 텍스트에어리어 */}
            <textarea
              ref={textareaRef}
              rows={7}
              value={currentPage.text}
              onChange={(e) => updateCurrentPage({ text: e.target.value })}
              placeholder={
                currentPage.referenceText
                  ? '위 AI 초안을 보며, 이 쪽 이야기를 내 문장으로 써 보세요...'
                  : '아이에게 들려줄 다정한 이야기를 적어 보세요...'
              }
              className="w-full manuscript-paper rounded-2xl border border-[#E8DFD1] px-4 py-3 font-serif-book text-base sm:text-lg text-[#2F2822] focus:outline-none focus:border-[#D97757]"
            />

            {/* 원고지 매수 */}
            {pagePaper && bookPaper && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B5E52]">
                <span>
                  이 쪽 <strong className="text-[#2F2822]">{pagePaper.charCount}자</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  책 전체 <strong className="text-[#2F2822]">{bookPaper.charCount}자</strong>,
                  200자 원고지 약{' '}
                  <strong className="text-[#2F2822]">{bookPaper.sheets}매</strong>
                </span>
                {aiPageCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#6B4A8A]">AI 도움 {aiPageCount}쪽</span>
                  </>
                )}
              </div>
            )}

            {/* 장면 설명 & 낭독 팁 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-[#6B5E52]">
                  그림 장면 메모
                </span>
                <input
                  type="text"
                  value={currentPage.sceneDescription}
                  onChange={(e) =>
                    updateCurrentPage({ sceneDescription: e.target.value })
                  }
                  placeholder="그림에 들어갈 장면을 간단히 적어 보세요"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-xs text-[#2F2822]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-bold text-[#6B5E52]">
                  읽어 주기 메모
                </span>
                <input
                  type="text"
                  value={currentPage.narrationNote}
                  onChange={(e) =>
                    updateCurrentPage({ narrationNote: e.target.value })
                  }
                  placeholder="예: 속삭이듯 천천히 읽어 주세요"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-xs text-[#2F2822]"
                />
              </label>
            </div>

            {/* 실시간 동화구연 리듬 HUD */}
            {rhythmReport && (
              <div className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#2F2822] flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#6E8B74]" />
                    소리 내어 읽기 점검 (퇴고용)
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      rhythmReport.scoreLabel === '아주 좋아요'
                        ? 'bg-[#EAF1EB] text-[#3C5B42]'
                        : rhythmReport.scoreLabel === '조금 다듬어요'
                        ? 'bg-[#FCF4DF] text-[#8A6719]'
                        : 'bg-[#F9EAE4] text-[#B35638]'
                    }`}
                  >
                    {rhythmReport.scoreLabel}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#FFFDF9] border border-[#EFE7DA] py-2 px-1">
                    <div className="text-[10px] text-[#8B7B6B]">평균 문장 길이</div>
                    <div className="text-sm font-bold text-[#2F2822]">
                      {rhythmReport.avgCharsPerSentence}자
                      <span className="text-[10px] font-normal text-[#8B7B6B]">
                        {' '}
                        / {rhythmReport.recommendedMaxChars}자
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FFFDF9] border border-[#EFE7DA] py-2 px-1">
                    <div className="text-[10px] text-[#8B7B6B]">예상 낭독</div>
                    <div className="text-sm font-bold text-[#2F2822]">
                      약 {rhythmReport.estimatedReadSeconds}초
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FFFDF9] border border-[#EFE7DA] py-2 px-1">
                    <div className="text-[10px] text-[#8B7B6B]">의성어·의태어</div>
                    <div className="text-sm font-bold text-[#D97757]">
                      {rhythmReport.detectedMimeticWords.length}개
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#6B5E52] leading-relaxed">
                  {rhythmReport.summaryMessage}
                </p>

                {rhythmReport.sentences.some((s) => s.isTooLong) && (
                  <div className="rounded-xl bg-[#FCF4DF]/75 border border-[#EED9A1] p-2.5 text-[11px] text-[#6B4E10] space-y-1">
                    {rhythmReport.sentences
                      .filter((s) => s.isTooLong)
                      .slice(0, 2)
                      .map((s, i) => (
                        <p key={`long-${i}`}>
                          • “{s.text.slice(0, 20)}…” ({s.charCount}자) →{' '}
                          {s.suggestion}
                        </p>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* 페이지 삽화 미리보기 & 생성 */}
            <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE]/60 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#2F2822]">
                  {currentPage.pageNumber}쪽 삽화
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGeneratePageArt()}
                    disabled={illustBusy}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D97757] hover:bg-[#C66546] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{illustBusy ? '그리는 중...' : '이 장면 삽화 그리기'}</span>
                  </button>
                  <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-xs font-medium text-[#2F2822] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>업로드</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadPageArt}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {currentPage.imageUrl ? (
                <div className="aspect-[4/3] max-h-56 w-full rounded-xl overflow-hidden border border-[#E8DFD1] bg-[#FFFDF9]">
                  <img
                    src={currentPage.imageUrl}
                    alt={`${currentPage.pageNumber}쪽 삽화`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="h-28 rounded-xl border border-dashed border-[#D6C9B6] flex items-center justify-center text-xs text-[#8B7B6B]">
                  아직 삽화가 없어요. 위 버튼으로 바로 그려볼 수 있어요.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 우측: 수석 편집자 코칭 / 퇴고 체크리스트 / 표현 보물상자 */}
        {!focusMode && (
          <aside
            className={`${
              mobilePane === 'assistant' ? 'flex' : 'hidden xl:flex'
            } xl:col-span-4 atelier-card rounded-3xl overflow-hidden flex-col`}
          >
            <div className="grid grid-cols-4 border-b border-[#EFE7DA] bg-[#FAF6EE]">
              {(
                [
                  { id: 'coaching', label: 'AI 편집자' },
                  { id: 'diagnosis', label: '전체 진단' },
                  { id: 'checklist', label: '퇴고 10선' },
                  { id: 'treasure', label: '표현 보물' },
                ] as { id: RightTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  className={`py-3 text-xs font-bold cursor-pointer transition-colors border-b-2 ${
                    rightTab === t.id
                      ? 'border-[#D97757] text-[#D97757] bg-[#FFFDF9]'
                      : 'border-transparent text-[#6B5E52] hover:text-[#2F2822]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="p-5 max-h-[720px] overflow-y-auto space-y-4">
              {rightTab === 'coaching' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#F9EAE4]/60 border border-[#ECCAC0] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#B35638]">
                      <MessageSquareHeart className="w-4 h-4" />
                      아동문학 수석 편집자 첨삭실
                    </div>
                    <p className="text-xs text-[#6B5E52] leading-relaxed">
                      지금 쓰신 {currentPage.pageNumber}쪽 원고를 소리 내어 읽는 관점에서 분석하고, 따뜻한 리라이팅 제안을 드립니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleRequestCoaching()}
                      disabled={coachingBusy}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#D97757] hover:bg-[#C66546] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {coachingBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>편집자가 원고를 읽고 있어요...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>이 페이지 코칭 받기</span>
                        </>
                      )}
                    </button>
                  </div>

                  {coaching && (
                    <div className="space-y-4">
                      <div className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-4 space-y-3">
                        <p className="text-xs text-[#2F2822] leading-relaxed font-medium">
                          {coaching.overallComment}
                        </p>
                        <div className="space-y-1.5">
                          {SCORE_LABELS.map((item) => {
                            const val = coaching.scores[item.key];
                            return (
                              <div
                                key={item.key}
                                className="flex items-center gap-2 text-[11px]"
                              >
                                <span className="w-20 text-[#6B5E52]">
                                  {item.label}
                                </span>
                                <div className="flex-1 h-2 rounded-full bg-[#E8DFD1] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#6E8B74]"
                                    style={{ width: `${(val / 5) * 100}%` }}
                                  />
                                </div>
                                <span className="w-6 text-right font-bold text-[#2F2822]">
                                  {val}/5
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#EAF1EB]/60 border border-[#C9DEC9] p-4 space-y-1.5">
                        <div className="text-xs font-bold text-[#3C5B42]">
                          반짝이는 강점
                        </div>
                        <ul className="text-xs text-[#2F2822] space-y-1">
                          {coaching.strengths.map((s, i) => (
                            <li key={`str-${i}`}>• {s}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-2xl bg-[#FCF4DF]/60 border border-[#EED9A1] p-4 space-y-1.5">
                        <div className="text-xs font-bold text-[#8A6719]">
                          더 좋아질 포인트
                        </div>
                        <ul className="text-xs text-[#2F2822] space-y-1">
                          {coaching.improvements.map((s, i) => (
                            <li key={`imp-${i}`}>• {s}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-2xl bg-[#FFFDF9] border border-[#D97757]/50 p-4 space-y-2.5">
                        <div className="text-xs font-bold text-[#D97757]">
                          편집자의 고쳐 쓰기 예시
                        </div>
                        {currentPage &&
                          !(rewriteUndo && rewriteUndo.pageId === currentPage.id) &&
                          currentPage.text.trim() !== coaching.rewriteSuggestion.trim() && (
                            <div className="rounded-xl bg-[#FAF6EE] border border-[#EFE7DA] p-2.5">
                              <div className="text-[11px] font-bold text-[#8B7B6B] mb-1">
                                지금 내 원고
                              </div>
                              <p className="font-serif-book text-sm text-[#6B5E52] leading-relaxed whitespace-pre-line">
                                {currentPage.text}
                              </p>
                            </div>
                          )}
                        <div className="text-[11px] font-bold text-[#8B7B6B]">
                          편집자 예시
                        </div>
                        <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line">
                          {coaching.rewriteSuggestion}
                        </p>
                        <p className="text-[11px] text-[#6B5E52] leading-relaxed">
                          예시는 참고용이에요. 공모전·투고 원고는 직접 고쳐 쓴 글이어야 해요
                          (응모 요강의 AI 사용 규정을 꼭 확인하세요).
                        </p>
                        {rewriteUndo && currentPage && rewriteUndo.pageId === currentPage.id ? (
                          <button
                            type="button"
                            onClick={handleUndoRewrite}
                            className="w-full min-h-11 py-2 rounded-xl border border-[#2F2822] text-[#2F2822] text-xs font-semibold cursor-pointer"
                          >
                            되돌리기 (넣기 전 원고로)
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleApplyRewrite}
                            className="w-full min-h-11 py-2 rounded-xl bg-[#2F2822] hover:bg-[#463C34] text-white text-xs font-semibold cursor-pointer"
                          >
                            이 예시를 원고에 넣기 (되돌릴 수 있어요)
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-[#6B5E52] italic bg-[#FAF6EE] rounded-xl p-3 border border-[#EFE7DA]">
                        “{coaching.encouragement}”
                      </p>
                    </div>
                  )}
                </div>
              )}

              {rightTab === 'diagnosis' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#2F2822]">
                      <ClipboardList className="w-4 h-4 text-[#6E8B74]" />
                      원고 전체 진단 (8가지)
                    </div>
                    <p className="text-xs text-[#6B5E52] leading-relaxed">
                      한 쪽씩이 아니라 처음부터 끝까지 읽고 첫 장면, 욕망과 결핍, 구조, 결말 여운, 연령, 고유함, 그림책다움, 문장 리듬을 봐요.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDiagnose()}
                      disabled={diagnosisBusy}
                      className="w-full inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {diagnosisBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>원고 전체를 읽는 중...</span>
                        </>
                      ) : (
                        <span>{diagnosis ? '다시 진단하기' : '진단 받기'}</span>
                      )}
                    </button>
                  </div>
                  {diagnosis && (
                    <div className="space-y-3">
                      <p className="text-xs text-[#2F2822] leading-relaxed">{diagnosis.summary}</p>
                      <div className="rounded-2xl bg-[#F9EAE4]/70 border border-[#ECCAC0] p-3 text-xs text-[#7A3B22] leading-relaxed">
                        <strong>먼저 고칠 것: </strong>
                        {diagnosis.topPriority}
                      </div>
                      <ul className="space-y-2">
                        {diagnosis.items.map((it) => (
                          <li key={it.key} className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-3 space-y-1.5">
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="w-20 font-bold text-[#2F2822]">{it.label}</span>
                              <div className="flex-1 h-2 rounded-full bg-[#E8DFD1] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${it.score <= 2 ? 'bg-[#D97757]' : 'bg-[#6E8B74]'}`}
                                  style={{ width: `${(it.score / 5) * 100}%` }}
                                />
                              </div>
                              <span className="w-7 text-right font-bold text-[#2F2822]">{it.score}/5</span>
                            </div>
                            <p className="text-[11px] text-[#6B5E52] leading-relaxed">{it.comment}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {rightTab === 'checklist' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#2F2822]">
                    <CheckSquare className="w-4 h-4 text-[#6E8B74]" />
                    동화 퇴고 10가지 황금 체크리스트
                  </div>
                  <div className="space-y-2">
                    {REVISION_CHECKLIST.map((item) => {
                      const checked = Boolean(checkedIds[item.id]);
                      return (
                        <label
                          key={item.id}
                          className={`block rounded-2xl border p-3 cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#EAF1EB]/60 border-[#6E8B74]'
                              : 'bg-[#FAF6EE]/60 border-[#E8DFD1]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setCheckedIds((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.checked,
                                }))
                              }
                              className="mt-1 accent-[#6E8B74]"
                            />
                            <div className="space-y-1">
                              <div className="text-xs font-bold text-[#2F2822]">
                                {item.title}
                              </div>
                              <p className="text-[11px] text-[#6B5E52] leading-snug">
                                {item.description}
                              </p>
                              <p className="text-[10px] text-[#44634A]">
                                {item.ageHint}
                              </p>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {rightTab === 'treasure' && (
                <div className="space-y-3">
                  <p className="text-xs text-[#6B5E52]">
                    원하는 표현을 클릭하면 커서 위치에 바로 들어갑니다.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {TREASURE_TABS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTreasureCat(t.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                          treasureCat === t.id
                            ? 'bg-[#D97757] text-white'
                            : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {treasureCat === 'verbs' ? (
                    <div className="space-y-2">
                      {SPEECH_VERBS.map((v) => (
                        <button
                          key={v.verb}
                          type="button"
                          onClick={() => insertSnippetAtCursor(v.verb)}
                          className="w-full text-left rounded-xl border border-[#E8DFD1] bg-[#FAF6EE]/60 hover:bg-[#F9EAE4]/60 p-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#D97757]">
                              {v.verb}
                            </span>
                            <span className="text-[10px] text-[#8B7B6B]">
                              클릭해 삽입
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6B5E52] mt-0.5">
                            {v.nuance}
                          </p>
                          <p className="text-[11px] font-serif-book text-[#2F2822] mt-1">
                            예: {v.example}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : treasureCat === 'formulas' ? (
                    <div className="space-y-3">
                      <div className="text-xs font-bold text-[#44634A]">
                        마음을 끄는 첫 문장 공식
                      </div>
                      {STORY_OPENERS.map((op) => (
                        <button
                          key={op.label}
                          type="button"
                          onClick={() => insertSnippetAtCursor(op.example)}
                          className="w-full text-left rounded-xl border border-[#E8DFD1] bg-[#FAF6EE]/60 hover:bg-[#EAF1EB]/60 p-3 cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[#2F2822]">
                            {op.label}
                          </div>
                          <div className="text-[11px] text-[#6B5E52] mt-0.5">
                            {op.pattern}
                          </div>
                          <div className="text-[11px] font-serif-book text-[#44634A] mt-1">
                            예: {op.example}
                          </div>
                        </button>
                      ))}
                      <div className="text-xs font-bold text-[#675785] pt-2">
                        여운이 남는 마지막 문장 공식
                      </div>
                      {STORY_CLOSERS.map((cl) => (
                        <button
                          key={cl.label}
                          type="button"
                          onClick={() => insertSnippetAtCursor(cl.example)}
                          className="w-full text-left rounded-xl border border-[#E8DFD1] bg-[#FAF6EE]/60 hover:bg-[#F0EDF6]/60 p-3 cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[#2F2822]">
                            {cl.label}
                          </div>
                          <div className="text-[11px] text-[#6B5E52] mt-0.5">
                            {cl.pattern}
                          </div>
                          <div className="text-[11px] font-serif-book text-[#675785] mt-1">
                            예: {cl.example}
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredExpressions.map((exp) => (
                        <button
                          key={exp.word}
                          type="button"
                          onClick={() => insertSnippetAtCursor(exp.word)}
                          className="w-full text-left rounded-xl border border-[#E8DFD1] bg-[#FAF6EE]/60 hover:bg-[#F9EAE4]/60 p-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#D97757]">
                              {exp.word}
                            </span>
                            <span className="text-[10px] text-[#8B7B6B]">
                              클릭해 삽입
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6B5E52] mt-0.5">
                            {exp.meaning}
                          </p>
                          <p className="text-[11px] font-serif-book text-[#2F2822] mt-1">
                            예: {exp.example}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
