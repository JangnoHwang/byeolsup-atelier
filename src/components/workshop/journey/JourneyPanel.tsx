import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Loader2, Save, Square } from 'lucide-react';
import type {
  AuthorSettings,
  BookJourney,
  JourneyStepId,
  LineEditItem,
  PageComposition,
  StoryBook,
  StoryPage,
} from '../../../types';
import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../../data/artStyles';
import { estimateImageWon, generateIllustration } from '../../../services/aiService';
import {
  compositionPrompt,
  formatSavedAt,
  JOURNEY_PARTS,
  JOURNEY_STEPS,
  normalizeComposition,
  normalizeJourney,
  RECOMMENDED_SCENES,
  SHOT_LABELS,
  TEXT_PLACE_LABELS,
  withJourney,
  withStepDone,
  withStepSaved,
} from '../../../services/journey';
import { checkMarket, lineEditManuscript, planComposition, runExpertPanel } from '../../../services/journeyAi';
import { applySplit, mergeWithNext } from '../../../services/pageSplitter';
import { countManuscriptPaper } from '../../../services/rhythmAnalyzer';
import { primaryBtn, secondaryBtn } from '../../common/ModalShell';
import { SplitPagesModal } from '../SplitPagesModal';
import { LineEditView, MarketView, ReviewView, TodoList } from './JourneyResults';

const OPEN_KEY = 'byeolsup-journey-open';
const ROUGH_STYLE =
  'rough loose pencil thumbnail sketch for a picture book dummy, black and white line drawing, simple shapes, minimal shading, white paper';

/** 글 양으로 어림한 장면 수 (연령별 한 장면에 들어가는 글자 수) */
const CHARS_PER_SCENE = { toddler: 40, kindergarten: 90, elementary: 180 } as const;

interface JourneyPanelProps {
  book: StoryBook;
  settings: AuthorSettings;
  /** 고친 내용 반영 (1.5초 뒤 자동 저장) */
  onChangeBook: (next: StoryBook) => void;
  /** 바로 저장 */
  onSaveBook: (next: StoryBook) => Promise<void>;
  /** 그리는 동안 고친 내용을 덮지 않도록 늘 최신 원고를 읽는다 */
  getLatestBook: () => StoryBook | null;
  onSetPageImage: (pageId: string, url: string, kind: 'rough' | 'final') => Promise<boolean>;
  onGoToPage: (pageIndex: number) => void;
  onOpenSubmission: () => void;
  onOpenBook: () => void;
  onPrintBook?: () => void;
  onOpenSubmissionLog?: () => void;
  onNotify: (message: string) => void;
}

export function JourneyPanel({
  book,
  settings,
  onChangeBook,
  onSaveBook,
  getLatestBook,
  onSetPageImage,
  onGoToPage,
  onOpenSubmission,
  onOpenBook,
  onPrintBook,
  onOpenSubmissionLog,
  onNotify,
}: JourneyPanelProps) {
  const journey = useMemo(() => normalizeJourney(book.journey), [book.journey]);
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem(OPEN_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [viewStep, setViewStep] = useState<JourneyStepId>(journey.current);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [drawing, setDrawing] = useState<{ done: number; total: number } | null>(null);
  const stopRef = useRef(false);

  // 다른 책을 열면 그 책이 와 있는 단계를 보여 준다
  useEffect(() => {
    setViewStep(normalizeJourney(book.journey).current);
    setError(null);
  }, [book.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleOpen = () => {
    setOpen((v) => {
      try {
        window.localStorage.setItem(OPEN_KEY, v ? 'off' : 'on');
      } catch {
        /* 무시 */
      }
      return !v;
    });
  };

  const latest = () => getLatestBook() ?? book;

  const patchJourney = (fn: (j: BookJourney) => Partial<BookJourney>) => {
    const b = latest();
    const j = normalizeJourney(b.journey);
    onChangeBook({ ...b, journey: { ...j, ...fn(j) } });
  };

  const updatePage = (pageId: string, patch: Partial<StoryPage>) => {
    const b = latest();
    onChangeBook({ ...b, pages: b.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)) });
  };

  const updateComposition = (page: StoryPage, patch: Partial<PageComposition>) => {
    updatePage(page.id, { composition: { ...normalizeComposition(page.composition), ...patch } });
  };

  /** AI 작업을 돌리고, 결과는 바로 저장한다 */
  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await work();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '작업을 마치지 못했어요. 다시 해 주세요.';
      setError(msg);
      onNotify(msg);
    } finally {
      setBusy(null);
    }
  };

  const saveStep = async () => {
    await onSaveBook(withStepSaved(latest(), viewStep));
    onNotify(`${viewStep}단계를 저장했어요. 지금 원고는 판본에도 남겼어요.`);
  };

  const finishStep = async (step: JourneyStepId = viewStep) => {
    const next = withStepDone(latest(), step);
    await onSaveBook(next);
    const nextStep = normalizeJourney(next.journey).current;
    setViewStep(nextStep);
    onNotify(
      step === 7
        ? '7단계까지 모두 마쳤어요. 정말 수고했어요!'
        : `${step}단계를 마치고 저장했어요. 이제 ${nextStep}단계예요.`
    );
  };

  const goToPageId = (pageId: string) => {
    const idx = latest().pages.findIndex((p) => p.id === pageId);
    if (idx >= 0) onGoToPage(idx);
  };

  // ---------- 단계별 작업 ----------

  const manuscriptReview = journey.reviews.find((r) => r.round === 'manuscript');
  const dummyReview = journey.reviews.find((r) => r.round === 'dummy');
  const lineEdits = journey.lineEdits[0];
  const marketFirst = journey.marketChecks.find((m) => m.stage === 'manuscript');
  const marketFinal = journey.marketChecks.find((m) => m.stage === 'final');

  const requestReview = (round: 'manuscript' | 'dummy') =>
    run(round === 'dummy' ? '세 전문가가 더미북을 보고 있어요… (1분쯤)' : '세 전문가가 원고를 읽고 있어요… (1분쯤)', async () => {
      const review = await runExpertPanel({ book: latest(), settings, round });
      const b = latest();
      const j = normalizeJourney(b.journey);
      await onSaveBook(withJourney(b, { reviews: [review, ...j.reviews].slice(0, 10) }));
      onNotify('세 전문가의 합평이 도착했어요. 저장했어요.');
    });

  const toggleTodo = (reviewId: string, todoId: string) =>
    patchJourney((j) => ({
      reviews: j.reviews.map((r) =>
        r.id === reviewId ? { ...r, todo: r.todo.map((t) => (t.id === todoId ? { ...t, done: !t.done } : t)) } : r
      ),
    }));

  const requestLineEdit = () =>
    run('편집자가 한 문장씩 첨삭하는 중이에요…', async () => {
      const set = await lineEditManuscript({
        book: latest(),
        settings,
        onProgress: (done, total) =>
          total > 1 && setBusy(`편집자가 한 문장씩 첨삭하는 중이에요… (${Math.min(done + 1, total)}/${total})`),
      });
      const b = latest();
      const j = normalizeJourney(b.journey);
      await onSaveBook(withJourney(b, { lineEdits: [set, ...j.lineEdits].slice(0, 3) }));
      onNotify(`빨간펜 첨삭 ${set.items.length}곳이 도착했어요. 저장했어요.`);
    });

  const setEditStatus = (item: LineEditItem, status: LineEditItem['status'], b: StoryBook = latest()) => {
    const j = normalizeJourney(b.journey);
    return {
      ...b,
      journey: {
        ...j,
        lineEdits: j.lineEdits.map((set, i) =>
          i === 0 ? { ...set, items: set.items.map((it) => (it.id === item.id ? { ...it, status } : it)) } : set
        ),
      },
    };
  };

  const applyEdit = (item: LineEditItem) => {
    const b = latest();
    const page = b.pages.find((p) => p.id === item.pageId);
    if (!page || !page.text.includes(item.original)) {
      onNotify('원고가 그사이 바뀌어서 이 문장을 찾지 못했어요. 「넘기기」를 누르고 직접 고쳐 주세요.');
      return;
    }
    const keepsVoice = item.category === '맞춤법' || item.category === '띄어쓰기';
    const withText: StoryBook = {
      ...b,
      pages: b.pages.map((p) =>
        p.id === item.pageId
          ? { ...p, text: p.text.replace(item.original, item.revised), aiAssisted: keepsVoice ? p.aiAssisted : true }
          : p
      ),
    };
    onChangeBook(setEditStatus(item, 'applied', withText));
  };

  const requestMarket = (stage: 'manuscript' | 'final') =>
    run('출판 기획자가 점검하는 중이에요…', async () => {
      const b0 = latest();
      const check = await checkMarket({ book: b0, settings, stage, oneLiner: normalizeJourney(b0.journey).oneLiner });
      const b = latest();
      const j = normalizeJourney(b.journey);
      await onSaveBook(withJourney(b, { marketChecks: [check, ...j.marketChecks].slice(0, 6) }));
      onNotify('판매 점검 결과가 도착했어요. 저장했어요.');
    });

  const requestComposition = () => {
    const hasAny = latest().pages.some((p) => {
      const c = normalizeComposition(p.composition);
      return c.shot || c.textPlace || c.imageStory;
    });
    const overwrite = hasAny
      ? window.confirm('이미 정한 구도가 있어요.\n\n[확인] 모든 쪽을 새 의견으로 바꾸기\n[취소] 비어 있는 쪽만 채우기')
      : true;
    return run('아트디렉터가 쪽마다 구도를 잡는 중이에요…', async () => {
      const plan = await planComposition({ book: latest(), settings });
      const b = latest();
      const pages = b.pages.map((p) => {
        const got = plan[p.id];
        if (!got) return p;
        const cur = normalizeComposition(p.composition);
        const empty = !cur.shot && !cur.textPlace && !cur.imageStory;
        return {
          ...p,
          composition: overwrite || empty ? got.composition : cur,
          sceneDescription: p.sceneDescription.trim() ? p.sceneDescription : got.sceneDescription,
        };
      });
      await onSaveBook(withStepSaved({ ...b, pages }, 5));
      onNotify('구도 의견을 쪽마다 넣고 저장했어요. 마음에 안 드는 곳은 바꿔 보세요.');
    });
  };

  const applySplitChunks = async (index: number, chunks: string[], scenes?: string[]) => {
    const before = withStepSaved(latest(), 4, '쪽 나누기 전 원고');
    await onSaveBook({ ...before, pages: applySplit(before.pages, index, chunks, scenes) });
    setSplitOpen(false);
    onNotify(`${chunks.length}쪽으로 나눴어요. 나누기 전 원고는 판본에 남겨 두었어요.`);
  };

  const mergePage = async (index: number) => {
    const b = latest();
    if (!window.confirm(`${index + 1}쪽과 ${index + 2}쪽을 한 쪽으로 합칠까요?`)) return;
    const before = withStepSaved(b, 4, '쪽 합치기 전 원고');
    await onSaveBook({ ...before, pages: mergeWithNext(before.pages, index) });
  };

  const drawPages = async (pageIds: string[], kind: 'rough' | 'final') => {
    if (pageIds.length === 0) return;
    stopRef.current = false;
    setError(null);
    setDrawing({ done: 0, total: pageIds.length });
    try {
      for (let i = 0; i < pageIds.length; i += 1) {
        if (stopRef.current) break;
        const b = latest();
        const page = b.pages.find((p) => p.id === pageIds[i]);
        if (!page) continue;
        const c = normalizeComposition(page.composition);
        const scene = [
          page.sceneDescription.trim() || page.text.trim().slice(0, 300),
          c.imageStory,
          compositionPrompt(c),
        ]
          .filter(Boolean)
          .join(', ');
        const url = await generateIllustration({
          scenePrompt: scene,
          characterBible: b.characterBiblePrompt,
          style: b.artStyle,
          settings,
          styleOverride: kind === 'rough' ? ROUGH_STYLE : undefined,
        });
        await onSetPageImage(page.id, url, kind);
        setDrawing({ done: i + 1, total: pageIds.length });
      }
      onNotify(stopRef.current ? '그리기를 멈췄어요. 그린 그림은 저장했어요.' : '그림을 모두 그려 넣고 저장했어요.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '그림을 그리지 못했어요.';
      setError(msg);
      onNotify(msg);
    } finally {
      setDrawing(null);
    }
  };

  const wonPerImage = estimateImageWon(settings);
  const priceHint = (n: number) =>
    wonPerImage === null
      ? '그림마다 요금이 들어요'
      : wonPerImage === 0
      ? '체험판은 임시 스케치를 넣어요 (요금 없음)'
      : `그림 1장 약 ${wonPerImage.toLocaleString('ko-KR')}원 · ${n}장이면 약 ${(
          Math.round((wonPerImage * n) / 10) * 10
        ).toLocaleString('ko-KR')}원`;

  // ---------- 화면 ----------

  const info = JOURNEY_STEPS.find((s) => s.id === viewStep)!;
  const paper = countManuscriptPaper(book.pages.map((p) => p.text).join('\n'));
  const chars = paper.charCount;
  const sheets = paper.sheets;
  const isBusy = Boolean(busy) || Boolean(drawing);
  const longestIndex = book.pages.reduce((best, p, i, arr) => (p.text.length > arr[best].text.length ? i : best), 0);

  const busyLine = busy ? (
    <p className="flex items-center gap-2 text-sm text-[#6B5E52]" role="status">
      <Loader2 className="w-4 h-4 animate-spin" />
      {busy}
    </p>
  ) : null;

  const drawingLine = drawing ? (
    <div className="flex flex-wrap items-center gap-3" role="status">
      <span className="flex items-center gap-2 text-sm text-[#6B5E52]">
        <Loader2 className="w-4 h-4 animate-spin" />
        그리는 중 {drawing.done}/{drawing.total}쪽
      </span>
      <button type="button" className={secondaryBtn} onClick={() => (stopRef.current = true)}>
        <Square className="w-4 h-4" />
        멈춤
      </button>
    </div>
  ) : null;

  const sectionTitle = (text: string) => <h4 className="text-base font-bold text-[#2F2822]">{text}</h4>;

  const renderStep = () => {
    switch (viewStep) {
      case 1:
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                ['글자', `${chars.toLocaleString('ko-KR')}자`],
                ['원고지', `약 ${sheets}매`],
                ['쪽', `${book.pages.length}쪽`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-[#FAF6EE] py-3">
                  <div className="text-xs text-[#6B5E52]">{k}</div>
                  <div className="text-base font-bold text-[#2F2822]">{v}</div>
                </div>
              ))}
            </div>
            <button type="button" className={secondaryBtn} onClick={() => onGoToPage(0)}>
              원고지로 가서 쓰기
            </button>
          </div>
        );

      case 2:
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={manuscriptReview ? secondaryBtn : primaryBtn}
                disabled={isBusy}
                onClick={() => void requestReview('manuscript')}
              >
                {manuscriptReview ? '고친 원고로 다시 합평 받기' : '세 전문가에게 합평 받기'}
              </button>
            </div>
            {busyLine}
            {manuscriptReview ? (
              <ReviewView review={manuscriptReview} onToggleTodo={(id) => toggleTodo(manuscriptReview.id, id)} />
            ) : (
              <p className="text-sm text-[#6B5E52]">
                편집자·아트디렉터·출판 기획자가 원고 전체를 읽고, 원문을 짚어 가며 자세히 평해 줘요.
              </p>
            )}
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <section className="space-y-3">
              {sectionTitle('빨간펜 첨삭')}
              <p className="text-sm text-[#6B5E52]">
                편집자가 원고 전체를 한 문장씩 보고, 고친 문장과 이유를 달아 줘요. 「넣기」를 누르면 원고에 바로 들어가요.
              </p>
              <button
                type="button"
                className={lineEdits ? secondaryBtn : primaryBtn}
                disabled={isBusy}
                onClick={() => void requestLineEdit()}
              >
                {lineEdits ? '고친 원고로 다시 첨삭 받기' : '원고 전체 빨간펜 첨삭 받기'}
              </button>
              {busyLine}
              {lineEdits && (
                <LineEditView
                  set={lineEdits}
                  onApply={applyEdit}
                  onSkip={(it) => onChangeBook(setEditStatus(it, 'skipped'))}
                  onReopen={(it) => onChangeBook(setEditStatus(it, 'open'))}
                  onGoToPage={goToPageId}
                />
              )}
            </section>

            {manuscriptReview && manuscriptReview.todo.length > 0 && (
              <section className="space-y-2 border-t border-[#EFE7DA] pt-5">
                <TodoList review={manuscriptReview} onToggleTodo={(id) => toggleTodo(manuscriptReview.id, id)} />
              </section>
            )}

            <section className="space-y-3 border-t border-[#EFE7DA] pt-5">
              {sectionTitle('한 줄 소개와 대상 나이')}
              <label className="block space-y-1.5">
                <span className="text-sm text-[#6B5E52]">이 책을 한 문장으로 소개해 보세요</span>
                <input
                  type="text"
                  value={journey.oneLiner}
                  onChange={(e) => patchJourney(() => ({ oneLiner: e.target.value }))}
                  placeholder="예: 겁 많은 다람쥐가 잃어버린 도토리를 찾으러 처음 숲 밖으로 나가는 이야기"
                  className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm text-[#2F2822]"
                />
              </label>
              <p className="text-sm text-[#2F2822]">
                대상 나이: <strong>{(AGE_GROUP_META[book.ageGroup] ?? AGE_GROUP_META.kindergarten).label}</strong>
                <span className="text-[#6B5E52]"> (쪽 목록 위 「대상 연령」에서 바꿔요)</span>
              </p>
              <p className="text-sm text-[#6B5E52]">
                글 양으로 보면 약 {Math.max(1, Math.round(chars / CHARS_PER_SCENE[book.ageGroup]))}장면이에요. 그림책은 보통{' '}
                {RECOMMENDED_SCENES.min}~{RECOMMENDED_SCENES.max}장면(32쪽)이에요.
              </p>
            </section>

            <section className="space-y-3 border-t border-[#EFE7DA] pt-5">
              {sectionTitle('첫 판매 점검')}
              <button
                type="button"
                className={secondaryBtn}
                disabled={isBusy}
                onClick={() => void requestMarket('manuscript')}
              >
                {marketFirst ? '다시 점검 받기' : '출판 기획자에게 점검 받기'}
              </button>
              {marketFirst && <MarketView check={marketFirst} />}
            </section>

            <section className="rounded-2xl bg-[#FCF4DF] border border-[#EED9A1] p-4 space-y-3">
              <h4 className="text-base font-bold text-[#8A6719]">여기가 갈림길이에요</h4>
              <p className="text-sm text-[#2F2822] leading-relaxed">
                한국 출판사는 보통 글 원고만 받고 그림 작가를 따로 붙여요. 여기까지 마쳤다면 글 원고로 공모전·출판사에 낼 수
                있어요. 그림책 모양까지 직접 만들어 보고 싶다면 2부로 가요.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondaryBtn} onClick={onOpenSubmission}>
                  글 원고로 투고 원고 만들기 (A4)
                </button>
                <button type="button" className={primaryBtn} onClick={() => void finishStep(3)}>
                  2부 더미북 만들기로 가기
                </button>
              </div>
            </section>
          </div>
        );

      case 4:
        return (
          <div className="space-y-4">
            <p className="text-sm text-[#2F2822]">
              지금 <strong>{book.pages.length}쪽</strong>이에요. 그림책은 보통 {RECOMMENDED_SCENES.min}~{RECOMMENDED_SCENES.max}
              장면이에요. 쪽을 넘기면 다음이 궁금해지는 곳에 「넘김」을 표시해 두세요.
            </p>
            <button type="button" className={primaryBtn} disabled={isBusy} onClick={() => setSplitOpen(true)}>
              긴 쪽 나누기
            </button>
            <ol className="divide-y divide-[#EFE7DA] rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9]">
              {book.pages.map((p, i) => {
                const c = normalizeComposition(p.composition);
                return (
                  <li key={p.id} className="flex items-center gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onGoToPage(i)}
                      className="flex-1 min-w-0 min-h-11 text-left cursor-pointer"
                    >
                      <span className="text-sm font-bold text-[#2F2822]">{p.pageNumber}쪽</span>
                      <span className="text-xs text-[#6B5E52]"> · {p.text.replace(/\s/g, '').length}자</span>
                      <span className="block text-sm text-[#6B5E52] truncate">{p.text.trim() || '빈 쪽'}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={c.pageTurn}
                      onClick={() => updateComposition(p, { pageTurn: !c.pageTurn })}
                      className={`shrink-0 min-h-11 px-3 rounded-xl border text-sm font-semibold cursor-pointer ${
                        c.pageTurn ? 'border-[#D97757] bg-[#F9EAE4] text-[#B35638]' : 'border-[#E8DFD1] text-[#6B5E52]'
                      }`}
                    >
                      넘김
                    </button>
                    {i < book.pages.length - 1 && (
                      <button
                        type="button"
                        onClick={() => void mergePage(i)}
                        className="shrink-0 min-h-11 px-2 text-sm text-[#6B5E52] hover:underline cursor-pointer"
                      >
                        아래와 합치기
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        );

      case 5:
        return (
          <div className="space-y-4">
            <button type="button" className={primaryBtn} disabled={isBusy} onClick={() => void requestComposition()}>
              아트디렉터에게 구도 의견 받기
            </button>
            {busyLine}
            <ol className="space-y-3">
              {book.pages.map((p, i) => {
                const c = normalizeComposition(p.composition);
                return (
                  <li key={p.id} className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 space-y-3">
                    <button type="button" onClick={() => onGoToPage(i)} className="block text-left w-full cursor-pointer">
                      <span className="text-sm font-bold text-[#2F2822]">{p.pageNumber}쪽</span>
                      {c.pageTurn && <span className="text-xs font-bold text-[#B35638]"> · 넘김</span>}
                      <span className="block font-serif-book text-sm text-[#6B5E52] line-clamp-2">{p.text.trim() || '빈 쪽'}</span>
                    </button>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-xs font-bold text-[#6B5E52]">보는 거리</span>
                        <select
                          value={c.shot}
                          onChange={(e) => updateComposition(p, { shot: e.target.value as PageComposition['shot'] })}
                          className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-2 text-sm text-[#2F2822]"
                        >
                          {Object.entries(SHOT_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs font-bold text-[#6B5E52]">글 자리</span>
                        <select
                          value={c.textPlace}
                          onChange={(e) =>
                            updateComposition(p, { textPlace: e.target.value as PageComposition['textPlace'] })
                          }
                          className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-2 text-sm text-[#2F2822]"
                        >
                          {Object.entries(TEXT_PLACE_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-[#6B5E52]">그림 장면 메모 (누가 어디서 무엇을)</span>
                      <input
                        type="text"
                        value={p.sceneDescription}
                        onChange={(e) => updatePage(p.id, { sceneDescription: e.target.value })}
                        className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm text-[#2F2822]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-[#6B5E52]">그림만 보여 줄 이야기 (글에 없는 것)</span>
                      <input
                        type="text"
                        value={c.imageStory}
                        onChange={(e) => updateComposition(p, { imageStory: e.target.value })}
                        placeholder="예: 창밖에서 고양이가 몰래 지켜보고 있어요"
                        className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm text-[#2F2822]"
                      />
                    </label>
                  </li>
                );
              })}
            </ol>
          </div>
        );

      case 6: {
        const missing = book.pages.filter((p) => !p.imageUrl || p.isSketch);
        return (
          <div className="space-y-6">
            <section className="space-y-3">
              {sectionTitle('러프 그림 넣기')}
              <p className="text-sm text-[#6B5E52]">
                연필 스케치 같은 대강의 그림이에요. 흐름을 보려는 시안이라 잘 그릴 필요는 없어요. 직접 그린 스케치는 원고지 아래
                「내 그림 넣기」로 넣을 수 있어요.
              </p>
              <p className="text-sm text-[#2F2822]">
                그림 없는 쪽 <strong>{missing.length}쪽</strong> · {priceHint(missing.length)}
              </p>
              {drawing ? (
                drawingLine
              ) : (
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={isBusy || missing.length === 0}
                  onClick={() => void drawPages(missing.map((p) => p.id), 'rough')}
                >
                  {missing.length === 0 ? '모든 쪽에 그림이 있어요' : `러프 그림 한꺼번에 그리기 (${missing.length}쪽)`}
                </button>
              )}
            </section>

            <section className="space-y-3 border-t border-[#EFE7DA] pt-5">
              {sectionTitle('더미북 보기·저장')}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondaryBtn} onClick={onOpenBook}>
                  그림책으로 넘겨 보기
                </button>
                {onPrintBook && (
                  <button type="button" className={secondaryBtn} onClick={onPrintBook}>
                    더미북 PDF로 저장
                  </button>
                )}
              </div>
            </section>

            <section className="space-y-3 border-t border-[#EFE7DA] pt-5">
              {sectionTitle('더미북 합평')}
              <button
                type="button"
                className={dummyReview ? secondaryBtn : primaryBtn}
                disabled={isBusy}
                onClick={() => void requestReview('dummy')}
              >
                {dummyReview ? '다시 더미북 합평 받기' : '세 전문가에게 더미북 합평 받기'}
              </button>
              {busyLine}
              {dummyReview && <ReviewView review={dummyReview} onToggleTodo={(id) => toggleTodo(dummyReview.id, id)} />}
            </section>
          </div>
        );
      }

      case 7: {
        const chosen = new Set(journey.finalPageIds);
        const style = ART_STYLE_PRESETS.find((s) => s.id === book.artStyle)?.nameKo ?? book.artStyle;
        const withImages = book.pages.filter((p) => p.imageUrl && !p.isSketch);
        return (
          <div className="space-y-6">
            <section className="rounded-2xl bg-[#FCF4DF] border border-[#EED9A1] p-4 space-y-2">
              <h4 className="text-base font-bold text-[#8A6719]">AI 그림을 낼 때 꼭 확인하세요</h4>
              <p className="text-sm text-[#2F2822] leading-relaxed">
                요즘 공모전 중에는 AI로 만든 그림을 받지 않거나, 썼다면 밝히라는 곳이 늘고 있어요. AI 그림은 러프·구도
                참고용으로 쓰는 게 안전해요. 응모 안내(요강)와 출판사 안내를 꼭 읽어 보세요.
              </p>
              <label className="flex items-start gap-3 min-h-11 cursor-pointer">
                <input
                  type="checkbox"
                  checked={journey.aiRuleChecked}
                  onChange={(e) => patchJourney(() => ({ aiRuleChecked: e.target.checked }))}
                  className="mt-0.5 w-5 h-5 accent-[#D97757] shrink-0"
                />
                <span className="text-sm text-[#2F2822]">낼 곳의 AI 그림 규정을 확인했어요</span>
              </label>
            </section>

            <section className="space-y-3">
              {sectionTitle('완성 그림 2~3장')}
              <p className="text-sm text-[#6B5E52]">
                투고할 때는 러프 더미북에 완성 그림 2~3장이면 충분해요. 가장 중요한 장면을 골라 주세요. (화풍: {style})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {book.pages.map((p) => {
                  const on = chosen.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        patchJourney((j) => ({
                          finalPageIds: on ? j.finalPageIds.filter((id) => id !== p.id) : [...j.finalPageIds, p.id],
                        }))
                      }
                      className={`min-h-11 min-w-11 px-3 rounded-xl border text-sm font-semibold cursor-pointer ${
                        on ? 'border-[#D97757] bg-[#F9EAE4] text-[#B35638]' : 'border-[#E8DFD1] text-[#6B5E52]'
                      }`}
                    >
                      {p.pageNumber}쪽{p.imageKind === 'final' ? ' ✓' : ''}
                    </button>
                  );
                })}
              </div>
              {drawing ? (
                drawingLine
              ) : (
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={isBusy || chosen.size === 0}
                  onClick={() => void drawPages(book.pages.filter((p) => chosen.has(p.id)).map((p) => p.id), 'final')}
                >
                  {chosen.size === 0 ? '그릴 쪽을 골라 주세요' : `고른 ${chosen.size}쪽 완성 그림 그리기`}
                </button>
              )}
              {chosen.size > 0 && <p className="text-xs text-[#6B5E52]">{priceHint(chosen.size)}</p>}
            </section>

            <section className="space-y-3 border-t border-[#EFE7DA] pt-5">
              {sectionTitle('제목과 표지')}
              <label className="block space-y-1.5">
                <span className="text-sm text-[#6B5E52]">제목</span>
                <input
                  type="text"
                  value={book.title}
                  onChange={(e) => onChangeBook({ ...latest(), title: e.target.value })}
                  className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm font-bold text-[#2F2822]"
                />
              </label>
              {withImages.length > 0 && (
                <label className="block space-y-1.5">
                  <span className="text-sm text-[#6B5E52]">표지 그림</span>
                  <select
                    value={withImages.find((p) => p.imageUrl === book.coverImageUrl)?.id ?? ''}
                    onChange={(e) => {
                      const p = withImages.find((x) => x.id === e.target.value);
                      if (p) onChangeBook({ ...latest(), coverImageUrl: p.imageUrl });
                    }}
                    className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm text-[#2F2822]"
                  >
                    <option value="">고르기</option>
                    {withImages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.pageNumber}쪽 그림
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                className={secondaryBtn}
                disabled={isBusy}
                onClick={() => void requestMarket('final')}
              >
                {marketFinal ? '다시 판매 점검 받기' : '출판 기획자에게 판매 점검·제목 의견 받기'}
              </button>
              {busyLine}
              {marketFinal && (
                <MarketView
                  check={marketFinal}
                  onUseTitle={(t) => {
                    onChangeBook({ ...latest(), title: t });
                    onNotify(`제목을 《${t}》로 바꿨어요.`);
                  }}
                />
              )}
            </section>

            <section className="space-y-3 border-t border-[#EFE7DA] pt-5">
              {sectionTitle('투고 꾸러미')}
              <ul className="space-y-1 text-sm text-[#2F2822]">
                {[
                  [book.pages.some((p) => p.imageKind === 'final'), '완성 그림'],
                  [Boolean(book.coverImageUrl), '표지 그림'],
                  [Boolean(marketFinal), '판매 점검'],
                  [journey.aiRuleChecked, 'AI 그림 규정 확인'],
                ].map(([ok, label]) => (
                  <li key={String(label)} className="flex items-center gap-2">
                    <span className={ok ? 'text-[#3C5B42]' : 'text-[#8B7B6B]'}>{ok ? '✓' : '○'}</span>
                    {label}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondaryBtn} onClick={onOpenSubmission}>
                  투고 원고 만들기 (A4)
                </button>
                {onPrintBook && (
                  <button type="button" className={secondaryBtn} onClick={onPrintBook}>
                    더미북 PDF로 저장
                  </button>
                )}
                {onOpenSubmissionLog && (
                  <button type="button" className={secondaryBtn} onClick={onOpenSubmissionLog}>
                    투고 기록장에 적기
                  </button>
                )}
              </div>
            </section>
          </div>
        );
      }
    }
  };

  const savedAt = journey.savedAt[String(viewStep)];

  return (
    <section className="atelier-card rounded-3xl" aria-label="그림책 완성 길잡이">
      {/* 머리: 제목 + 지금 단계 + 접기 */}
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left cursor-pointer"
      >
        <span className="min-w-0">
          <span className="block text-base font-bold text-[#2F2822]">그림책 완성 길잡이</span>
          <span className="block text-sm text-[#6B5E52] truncate">
            지금 {journey.current}단계 {JOURNEY_STEPS[journey.current - 1].title} · 7단계 중 {journey.done.length}단계 마침
          </span>
        </span>
        <span className="shrink-0 inline-flex items-center gap-1 text-sm font-semibold text-[#6B5E52]">
          {open ? '접기' : '펼치기'}
          {open ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </span>
      </button>

      {open && (
        <div className="px-4 sm:px-6 pb-5 space-y-5">
          {/* 단계 표시: 1부 / 2부 */}
          <nav className="grid grid-cols-1 md:grid-cols-[3fr_4fr] gap-3" aria-label="단계">
            {JOURNEY_PARTS.map((part) => (
              <div key={part.part} className="space-y-1.5">
                <p className="text-xs font-bold text-[#6B5E52]">{part.title}</p>
                <ol className={`grid gap-1.5 ${part.part === 1 ? 'grid-cols-3' : 'grid-cols-4'}`}>
                  {JOURNEY_STEPS.filter((s) => s.part === part.part).map((s) => {
                    const done = journey.done.includes(s.id);
                    const viewing = s.id === viewStep;
                    const current = s.id === journey.current;
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => setViewStep(s.id)}
                          aria-current={viewing ? 'step' : undefined}
                          className={`w-full min-h-14 rounded-xl border px-1 py-1.5 text-center cursor-pointer ${
                            viewing
                              ? 'border-[#D97757] bg-[#F9EAE4]'
                              : done
                              ? 'border-[#C9DEC9] bg-[#EAF1EB]'
                              : 'border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE]'
                          }`}
                        >
                          <span
                            className={`block text-xs font-bold ${
                              viewing ? 'text-[#B35638]' : done ? 'text-[#3C5B42]' : 'text-[#6B5E52]'
                            }`}
                          >
                            {done ? <Check className="inline w-3.5 h-3.5 -mt-0.5" /> : s.id}
                            {current && !done ? ' 지금' : ''}
                          </span>
                          <span className="block text-sm font-semibold text-[#2F2822] leading-tight">{s.short}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </nav>

          {/* 지금 보는 단계 */}
          <div className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 sm:p-5 space-y-4">
            <header className="space-y-1.5">
              <h3 className="font-serif-book text-xl font-bold text-[#2F2822]">
                {info.id}단계 · {info.title}
              </h3>
              <p className="text-sm text-[#2F2822] leading-relaxed">{info.what}</p>
              <p className="text-sm text-[#3C5B42]">
                <strong>끝났다는 기준</strong> · {info.doneWhen}
              </p>
            </header>

            {error && (
              <p className="rounded-xl bg-[#F9EAE4] px-3 py-2 text-sm text-[#B35638]" role="alert">
                {error}
              </p>
            )}

            {renderStep()}

            {/* 단계마다 저장 */}
            <footer className="flex flex-wrap items-center gap-2 border-t border-[#EFE7DA] pt-4">
              <button type="button" className={secondaryBtn} disabled={isBusy} onClick={() => void saveStep()}>
                <Save className="w-4 h-4" />이 단계 저장
              </button>
              {viewStep !== 3 && (
                <button type="button" className={primaryBtn} disabled={isBusy} onClick={() => void finishStep()}>
                  {viewStep === 7 ? '7단계 마치기' : `마치고 ${viewStep + 1}단계로`}
                </button>
              )}
              <span className="text-xs text-[#6B5E52] ml-auto">
                {savedAt ? `이 단계 저장 ${formatSavedAt(savedAt)}` : '글은 고칠 때마다 저절로 저장돼요'}
              </span>
            </footer>
          </div>
        </div>
      )}

      {splitOpen && (
        <SplitPagesModal
          pages={book.pages}
          initialIndex={longestIndex}
          ageGroup={book.ageGroup}
          settings={settings}
          onApply={(i, chunks, scenes) => void applySplitChunks(i, chunks, scenes)}
          onClose={() => setSplitOpen(false)}
        />
      )}
    </section>
  );
}
