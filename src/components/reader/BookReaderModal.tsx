import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Feather,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../data/artStyles';
import { splitKoreanSentences } from '../../services/rhythmAnalyzer';
import {
  VOICE_PRESETS,
  getKoreanVoices,
  isSpeechSupported,
  speakSegments,
  stopSpeaking,
} from '../../services/ttsService';
import type { StoryBook, VoicePresetId } from '../../types';
import type { PrintLayoutMode } from './PrintBookView';

interface BookReaderModalProps {
  book: StoryBook;
  initialRate: number;
  initialPreset: VoicePresetId;
  onClose: () => void;
  onEditInWorkshop: (bookId: string) => void;
  onPreparePrint: (layout: PrintLayoutMode) => void;
}

export function BookReaderModal({
  book,
  initialRate,
  initialPreset,
  onClose,
  onEditInWorkshop,
  onPreparePrint,
}: BookReaderModalProps) {
  // 0 = 표지, 1..pages.length = 본문 펼침, pages.length+1 = 작가의 말/판권
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [isReading, setIsReading] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number>(-1);
  const [ttsRate, setTtsRate] = useState(initialRate);
  const [voicePreset, setVoicePreset] = useState<VoicePresetId>(initialPreset);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [ttsError, setTtsError] = useState<string>('');
  const [showPrintMenu, setShowPrintMenu] = useState(false);
  const [printLayout, setPrintLayout] = useState<PrintLayoutMode>('spread');

  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;
  // 읽는 중 설정을 바꾸면 다음 문장/쪽부터 최신 값을 쓰도록 ref 로 들고 있는다
  const ttsRateRef = useRef(ttsRate);
  ttsRateRef.current = ttsRate;
  const voicePresetRef = useRef(voicePreset);
  voicePresetRef.current = voicePreset;
  const selectedVoiceURIRef = useRef(selectedVoiceURI);
  selectedVoiceURIRef.current = selectedVoiceURI;
  // isReading 은 정지 순간 바로 false 가 되어야 하므로 ref 를 직접 관리한다
  const isReadingRef = useRef(false);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const speechStartedAtRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const totalSpreads = book.pages.length + 2;
  const currentPage =
    spreadIndex >= 1 && spreadIndex <= book.pages.length
      ? book.pages[spreadIndex - 1]
      : null;

  const pageSentences = useMemo(
    () => (currentPage ? splitKoreanSentences(currentPage.text) : []),
    [currentPage]
  );

  useEffect(() => {
    let active = true;
    void getKoreanVoices().then((koVoices) => {
      if (!active) return;
      setVoices(koVoices);
      if (koVoices.length > 0) {
        setSelectedVoiceURI((prev) => prev || koVoices[0].voiceURI);
      }
    });
    return () => {
      active = false;
      isReadingRef.current = false;
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      stopSpeaking();
    };
  }, []);

  const setReading = useCallback((value: boolean) => {
    isReadingRef.current = value;
    setIsReading(value);
  }, []);

  const clearAutoAdvanceTimer = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    isReadingRef.current = false;
    clearAutoAdvanceTimer();
    stopSpeaking();
    setIsReading(false);
    setActiveSegmentIdx(-1);
  }, [clearAutoAdvanceTimer]);

  const speakCurrentSpreadRef = useRef<(idx: number) => void>(() => {});

  const speakCurrentSpread = useCallback(
    (targetSpreadIdx: number) => {
      clearAutoAdvanceTimer();
      setTtsError('');
      if (!isSpeechSupported()) {
        setTtsError('이 브라우저는 읽어 주기를 지원하지 않아요.');
        setReading(false);
        return;
      }

      let textToRead = '';
      if (targetSpreadIdx === 0) {
        textToRead = `${book.title}. ${book.subtitle ? book.subtitle + '.' : ''} 지은이 ${book.authorName}.`;
      } else if (targetSpreadIdx <= book.pages.length) {
        textToRead = book.pages[targetSpreadIdx - 1]?.text ?? '';
      } else {
        textToRead = book.dedication
          ? `작가의 말. ${book.dedication}`
          : '이야기가 모두 끝났어요. 오늘도 따뜻한 꿈 꾸세요.';
      }

      if (!textToRead.trim()) {
        setReading(false);
        return;
      }

      setReading(true);
      setActiveSegmentIdx(0);
      speechStartedAtRef.current = Date.now();

      speakSegments({
        text: textToRead,
        rate: ttsRateRef.current,
        preset: voicePresetRef.current,
        voiceURI: selectedVoiceURIRef.current || undefined,
        onSegmentStart: (idx) => {
          setActiveSegmentIdx(idx);
        },
        onEnd: () => {
          setActiveSegmentIdx(-1);
          const elapsed = Date.now() - speechStartedAtRef.current;
          if (
            elapsed >= 700 &&
            autoAdvanceRef.current &&
            isReadingRef.current &&
            targetSpreadIdx < totalSpreads - 1
          ) {
            const nextIdx = targetSpreadIdx + 1;
            setSpreadIndex(nextIdx);
            clearAutoAdvanceTimer();
            autoAdvanceTimerRef.current = window.setTimeout(() => {
              autoAdvanceTimerRef.current = null;
              if (isReadingRef.current) {
                speakCurrentSpreadRef.current(nextIdx);
              }
            }, 420);
          } else {
            setReading(false);
          }
        },
        onError: (err) => {
          setTtsError(err);
          setReading(false);
          setActiveSegmentIdx(-1);
        },
      });
    },
    [book, clearAutoAdvanceTimer, setReading, totalSpreads]
  );
  speakCurrentSpreadRef.current = speakCurrentSpread;

  const togglePlay = () => {
    if (isReading) {
      stopPlayback();
    } else {
      speakCurrentSpread(spreadIndex);
    }
  };

  const goToSpread = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(totalSpreads - 1, nextIdx));
      if (clamped === spreadIndex) return;
      stopPlayback();
      setSpreadIndex(clamped);
    },
    [spreadIndex, stopPlayback, totalSpreads]
  );

  // 키보드 좌우 화살표 지원
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopPlayback();
        onClose();
      } else if (e.key === 'ArrowRight') {
        goToSpread(spreadIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        goToSpread(spreadIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goToSpread, onClose, spreadIndex, stopPlayback]);

  const ageMeta = AGE_GROUP_META[book.ageGroup] ?? AGE_GROUP_META.kindergarten;
  const styleMeta = ART_STYLE_PRESETS.find((s) => s.id === book.artStyle);

  const handlePrintClick = (layout: PrintLayoutMode) => {
    setPrintLayout(layout);
    setShowPrintMenu(false);
    onPreparePrint(layout);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2F2822]/75 backdrop-blur-sm flex flex-col justify-between p-3 sm:p-6 overflow-y-auto">
      {/* 상단 툴바 */}
      <div className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF9] border border-[#E8DFD1] rounded-2xl px-4 py-3 shadow-lg">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#F9EAE4] text-[#D97757] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-serif-book font-bold text-base sm:text-lg text-[#2F2822] truncate">
              {book.title}
            </h2>
            <p className="text-xs text-[#6B5E52] truncate">
              {ageMeta.label} · {styleMeta?.nameKo} · 글·그림 {book.authorName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onEditInWorkshop(book.id);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-medium text-[#2F2822] cursor-pointer"
          >
            <Feather className="w-3.5 h-3.5 text-[#D97757]" />
            <span>집필실에서 다듬기</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPrintMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C9DEC9] bg-[#EAF1EB] hover:bg-[#DCE9DE] text-xs font-semibold text-[#3C5B42] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF 동화책 저장</span>
            </button>
            {showPrintMenu && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] shadow-xl p-3 z-20 space-y-2">
                <p className="text-xs font-semibold text-[#2F2822] px-1">
                  인쇄 / PDF 레이아웃 선택
                </p>
                <button
                  type="button"
                  onClick={() => handlePrintClick('spread')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                    printLayout === 'spread'
                      ? 'bg-[#F9EAE4] border-[#ECCAC0] text-[#2F2822]'
                      : 'bg-[#FAF6EE] border-[#E8DFD1] hover:bg-[#F3ECE0]'
                  }`}
                >
                  <div className="font-semibold">양면 펼침 그림책 (추천)</div>
                  <div className="text-[11px] text-[#6B5E52]">
                    왼쪽 삽화 + 오른쪽 본문 (인쇄 시 가로 방향 권장)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintClick('single')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                    printLayout === 'single'
                      ? 'bg-[#F9EAE4] border-[#ECCAC0] text-[#2F2822]'
                      : 'bg-[#FAF6EE] border-[#E8DFD1] hover:bg-[#F3ECE0]'
                  }`}
                >
                  <div className="font-semibold">세로 단면 동화책</div>
                  <div className="text-[11px] text-[#6B5E52]">
                    위쪽 큰 삽화 + 아래쪽 본문 (A4 세로 인쇄용)
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onClose();
            }}
            className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-[#6B5E52] cursor-pointer"
            aria-label="뷰어 닫기"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      {/* 중앙 책 펼침 무대 (모바일 좌우 스와이프 책 넘김 지원) */}
      <div
        className="max-w-6xl w-full mx-auto my-4 flex-1 flex flex-col items-center justify-center"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            if (dx < 0) goToSpread(spreadIndex + 1);
            else goToSpread(spreadIndex - 1);
          }
        }}
      >
        <div
          key={spreadIndex}
          className="page-turn-enter w-full bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden min-h-[420px] lg:min-h-[540px] flex flex-col"
        >
          {spreadIndex === 0 ? (
            /* 표지 화면 */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 items-center bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F6EDE0] p-6 sm:p-10 gap-8">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border-2 border-[#E8DFD1] shadow-md bg-[#FAF6EE]">
                {book.coverImageUrl || book.pages[0]?.imageUrl ? (
                  <img
                    src={book.coverImageUrl || book.pages[0]?.imageUrl}
                    alt={book.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#8B7B6B] text-sm p-6 text-center">
                    표지 삽화를 기다리고 있어요
                  </div>
                )}
              </div>
              <div className="text-center lg:text-left space-y-4 px-2">
                {book.seriesName && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FCF4DF] border border-[#EED9A1] text-xs font-semibold text-[#8A6719]">
                    <Sparkles className="w-3.5 h-3.5" />
                    {book.seriesName} · 제{book.seriesOrder ?? 1}권
                  </span>
                )}
                <h1 className="text-3xl sm:text-4xl font-bold font-serif-book text-[#2F2822] leading-snug">
                  {book.title}
                </h1>
                {book.subtitle && (
                  <p className="text-base sm:text-lg font-serif-book text-[#6B5E52]">
                    {book.subtitle}
                  </p>
                )}
                <div className="pt-2 flex flex-wrap gap-2 justify-center lg:justify-start">
                  <span className="text-xs px-3 py-1 rounded-full bg-[#EAF1EB] text-[#44634A]">
                    {ageMeta.label} ({ageMeta.range})
                  </span>
                  <span className="text-xs px-3 py-1 rounded-full bg-[#F9EAE4] text-[#B35638]">
                    총 {book.pages.length}장면
                  </span>
                </div>
                <p className="text-sm font-medium text-[#2F2822] pt-2">
                  글·그림 {book.authorName}
                </p>
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => goToSpread(1)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white font-semibold text-sm shadow-sm cursor-pointer transition-colors"
                  >
                    <span>책 펼치기</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : currentPage ? (
            /* 본문 양면 펼침 */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 lg:book-gutter">
              {/* 왼쪽 페이지: 삽화 */}
              <div className="p-5 sm:p-8 bg-[#FAF6EE]/70 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#EFE7DA]">
                <div className="flex items-center justify-between text-xs text-[#8B7B6B] mb-3">
                  <span>장면 {currentPage.pageNumber}</span>
                  <span>{styleMeta?.nameKo}</span>
                </div>
                <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#E8DFD1] bg-[#FFFDF9] shadow-sm flex items-center justify-center">
                  {currentPage.imageUrl ? (
                    <img
                      src={currentPage.imageUrl}
                      alt={`${currentPage.pageNumber}쪽 삽화`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="p-6 text-center space-y-2">
                      <p className="text-sm font-medium text-[#6B5E52]">
                        아직 삽화가 그려지지 않은 장면이에요
                      </p>
                      <p className="text-xs text-[#9A8B7C]">
                        {currentPage.sceneDescription}
                      </p>
                    </div>
                  )}
                </div>
                <p className="mt-3 text-xs text-[#8B7B6B] line-clamp-2">
                  장면 스케치: {currentPage.sceneDescription}
                </p>
              </div>

              {/* 오른쪽 페이지: 본문 + 낭독 팁 */}
              <div className="p-6 sm:p-10 flex flex-col justify-between bg-[#FFFDF9]">
                <div className="flex items-center justify-between text-xs text-[#8B7B6B]">
                  <span className="truncate">{book.title}</span>
                  <span>
                    {currentPage.pageNumber} / {book.pages.length}
                  </span>
                </div>

                <div className="my-auto py-6">
                  <div className="font-serif-book text-xl sm:text-2xl leading-[2.05] text-[#2F2822] space-y-3">
                    {pageSentences.length > 0 ? (
                      pageSentences.map((sentence, sIdx) => {
                        const isHighlighted = isReading && activeSegmentIdx === sIdx;
                        return (
                          <span
                            key={`${currentPage.id}-s-${sIdx}`}
                            className={`inline transition-colors duration-200 rounded px-1 -mx-1 ${
                              isHighlighted
                                ? 'bg-[#FCF4DF] text-[#2F2822] shadow-xs'
                                : ''
                            }`}
                          >
                            {sentence}{' '}
                          </span>
                        );
                      })
                    ) : (
                      <p className="whitespace-pre-line">{currentPage.text}</p>
                    )}
                  </div>
                </div>

                {/* 동화구연 낭독 노트 */}
                {currentPage.narrationNote && (
                  <div className="rounded-xl bg-[#FAF6EE] border border-[#E8DFD1] px-4 py-3 text-xs text-[#6B5E52]">
                    <span className="font-semibold text-[#D97757] mr-1.5">
                      읽어 주기 팁:
                    </span>
                    {currentPage.narrationNote}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* 마지막 페이지: 작가의 말 & 다시 읽기 */
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 sm:p-12 bg-gradient-to-b from-[#FFFDF9] to-[#FAF6EE] space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#FCF4DF] text-[#B88318] flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <div className="space-y-2 max-w-xl">
                <p className="text-xs font-semibold tracking-widest text-[#D97757]">
                  이야기의 끝에서
                </p>
                <h2 className="text-2xl sm:text-3xl font-serif-book font-bold text-[#2F2822]">
                  {book.title}
                </h2>
                {book.dedication && (
                  <p className="font-serif-book text-base text-[#6B5E52] italic pt-2">
                    “{book.dedication}”
                  </p>
                )}
              </div>
              <div className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-5 text-sm text-[#6B5E52] space-y-2 text-left">
                <div>
                  <strong className="text-[#2F2822]">이야기 주제:</strong> {book.theme}
                </div>
                <div>
                  <strong className="text-[#2F2822]">담은 마음:</strong> {book.moral}
                </div>
              </div>
              <button
                type="button"
                onClick={() => goToSpread(0)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-sm font-medium text-[#2F2822] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>표지부터 다시 읽기</span>
              </button>
            </div>
          )}
        </div>
        <p className="lg:hidden text-[11px] text-[#FAF6EE]/80 mt-2">
          손가락으로 좌우로 밀어서 책장을 넘길 수 있어요
        </p>
      </div>

      {/* 하단 페이지 네비게이션 + 동화구연 TTS 컨트롤 */}
      <div className="max-w-6xl w-full mx-auto bg-[#FFFDF9] border border-[#E8DFD1] rounded-2xl px-4 py-3 shadow-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 페이지 넘김 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goToSpread(spreadIndex - 1)}
              disabled={spreadIndex === 0}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] disabled:opacity-40 text-xs font-medium text-[#2F2822] cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>이전 장</span>
            </button>
            <span className="text-xs font-medium text-[#6B5E52] px-2">
              {spreadIndex === 0
                ? '표지'
                : spreadIndex <= book.pages.length
                ? `${spreadIndex} / ${book.pages.length}쪽`
                : '작가의 말'}
            </span>
            <button
              type="button"
              onClick={() => goToSpread(spreadIndex + 1)}
              disabled={spreadIndex >= totalSpreads - 1}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] disabled:opacity-40 text-xs font-medium text-[#2F2822] cursor-pointer disabled:cursor-not-allowed"
            >
              <span>다음 장</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 동화구연 플레이어 */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-[#6B5E52]">
              <Volume2 className="w-4 h-4 text-[#D97757]" />
              <span className="font-medium text-[#2F2822]">읽어 주기</span>
            </div>

            <button
              type="button"
              onClick={togglePlay}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer transition-colors ${
                isReading
                  ? 'bg-[#6E8B74] hover:bg-[#5B7660]'
                  : 'bg-[#D97757] hover:bg-[#C66546]'
              }`}
            >
              {isReading ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isReading ? '낭독 멈추기' : '소리 내어 읽어주기'}</span>
            </button>

            {isReading && (
              <button
                type="button"
                onClick={stopPlayback}
                className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] text-[#6B5E52] cursor-pointer"
                aria-label="낭독 정지"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            )}

            <select
              value={voicePreset}
              onChange={(e) => setVoicePreset(e.target.value as VoicePresetId)}
              className="text-xs rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-2.5 py-2 text-[#2F2822]"
              aria-label="낭독 톤 선택"
            >
              {Object.values(VOICE_PRESETS).map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>

            {voices.length > 0 && (
              <select
                value={selectedVoiceURI}
                onChange={(e) => setSelectedVoiceURI(e.target.value)}
                className="text-xs rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-2.5 py-2 text-[#2F2822] max-w-[150px]"
                aria-label="한국어 목소리 선택"
              >
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}

            <label className="flex items-center gap-1.5 text-xs text-[#6B5E52]">
              <span>속도 {ttsRate.toFixed(2)}x</span>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={ttsRate}
                onChange={(e) => setTtsRate(Number(e.target.value))}
                className="w-20 accent-[#D97757]"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs text-[#6B5E52] cursor-pointer">
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
                className="accent-[#6E8B74]"
              />
              <span>자동 책 넘김</span>
            </label>
          </div>
        </div>

        {ttsError && (
          <p className="text-xs text-[#B35638] bg-[#F9EAE4] px-3 py-1.5 rounded-lg">
            {ttsError}
          </p>
        )}
      </div>
    </div>
  );
}
