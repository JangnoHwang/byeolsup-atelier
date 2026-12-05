import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Loader2, Pause, Play, Send } from 'lucide-react';
import { ART_STYLE_PRESETS } from '../../data/artStyles';
import {
  checkRules,
  findExercise,
  LEVEL_LABELS,
  PRACTICE_CRITERIA,
  PRACTICE_EXERCISES,
  type PracticeExercise,
} from '../../data/practiceExercises';
import { MAX_PRACTICE_DRAFTS } from '../../services/extraStorage';
import { reviewPractice } from '../../services/practiceAi';
import { analyzeStoryRhythm } from '../../services/rhythmAnalyzer';
import { isSpeechSupported, speakSegments, stopSpeaking } from '../../services/ttsService';
import type {
  AuthorSettings,
  PracticeCriterion,
  PracticeDraft,
  PracticeLevel,
  PracticePiece,
  StoryBook,
} from '../../types';
import { primaryBtn, secondaryBtn } from '../common/ModalShell';

/** 다른 화면(수업·오늘의 10분)에서 연습장으로 넘어올 때 */
export interface PracticeIntent {
  key: number;
  exerciseId?: string;
  text?: string;
}

interface PracticeBookProps {
  pieces: PracticePiece[];
  settings: AuthorSettings;
  intent?: PracticeIntent | null;
  /** 넘어온 요청을 처리했으면 지운다 (화면을 다시 열 때 또 만들지 않게) */
  onIntentHandled?: () => void;
  onUpsert: (piece: PracticePiece) => void;
  onSaveBook: (book: StoryBook) => Promise<StoryBook>;
  onOpenInWorkshop: (bookId: string) => void;
  onOpenLesson?: (lessonId: string) => void;
  onNotify: (message: string) => void;
}

const DRAFT_NAMES = ['초고', '2고', '3고'];

const LEVEL_STYLE: Record<PracticeLevel, string> = {
  notyet: 'bg-[#FCF4DF] text-[#8A6719]',
  almost: 'bg-[#F3ECE0] text-[#2F2822]',
  good: 'bg-[#EAF1EB] text-[#3C5B42]',
};

function lessonLabel(id: string): string {
  const n = id.replace('lesson-', '');
  return `${n}강`;
}

function dateLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function newPiece(exercise: PracticeExercise, text = ''): PracticePiece {
  const now = new Date().toISOString();
  return {
    id: `practice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    exerciseId: exercise.id,
    title: `${exercise.title} · ${dateLabel(now)}`,
    drafts: [{ text, savedAt: now, selfMarks: {} }],
    createdAt: now,
    updatedAt: now,
  };
}

/** 밑줄 친 구절을 글 안에서 표시한다 */
function Highlighted({ text, quotes }: { text: string; quotes: string[] }) {
  const parts = useMemo(() => {
    const qs = quotes.filter((q) => q && text.includes(q));
    if (!qs.length) return [{ t: text, on: false }];
    const out: { t: string; on: boolean }[] = [];
    let rest = text;
    while (rest) {
      let best = -1;
      let bestQ = '';
      for (const q of qs) {
        const i = rest.indexOf(q);
        if (i >= 0 && (best < 0 || i < best)) {
          best = i;
          bestQ = q;
        }
      }
      if (best < 0) {
        out.push({ t: rest, on: false });
        break;
      }
      if (best > 0) out.push({ t: rest.slice(0, best), on: false });
      out.push({ t: bestQ, on: true });
      rest = rest.slice(best + bestQ.length);
    }
    return out;
  }, [text, quotes]);
  return (
    <p className="font-serif-book text-base text-[#2F2822] leading-relaxed whitespace-pre-line">
      {parts.map((p, i) =>
        p.on ? (
          <mark key={i} className="bg-transparent text-[#2F2822] underline decoration-[#D97757] decoration-2 underline-offset-4">
            {p.t}
          </mark>
        ) : (
          <span key={i}>{p.t}</span>
        )
      )}
    </p>
  );
}

export function PracticeBook({
  pieces,
  settings,
  intent,
  onIntentHandled,
  onUpsert,
  onSaveBook,
  onOpenInWorkshop,
  onOpenLesson,
  onNotify,
}: PracticeBookProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const handledIntent = useRef<number | null>(null);

  // 수업·오늘의 10분에서 넘어오면 바로 새 연습 글을 연다
  useEffect(() => {
    if (!intent || handledIntent.current === intent.key) return;
    handledIntent.current = intent.key;
    const piece = newPiece(findExercise(intent.exerciseId ?? 'free'), intent.text ?? '');
    onUpsert(piece);
    setOpenId(piece.id);
    onIntentHandled?.();
  }, [intent, onUpsert, onIntentHandled]);

  const open = pieces.find((p) => p.id === openId) ?? null;
  if (open) {
    return (
      <PracticeEditor
        key={open.id}
        piece={open}
        settings={settings}
        onUpsert={onUpsert}
        onBack={() => setOpenId(null)}
        onSaveBook={onSaveBook}
        onOpenInWorkshop={onOpenInWorkshop}
        onOpenLesson={onOpenLesson}
        onNotify={onNotify}
      />
    );
  }

  const unfinished = pieces.find((p) => !p.finished && p.drafts.some((d) => d.text.trim()));
  const countBy = (id: string) => pieces.filter((p) => p.exerciseId === id).length;
  const start = (ex: PracticeExercise) => {
    const piece = newPiece(ex);
    onUpsert(piece);
    setOpenId(piece.id);
  };

  return (
    <div className="space-y-4">
      <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="font-serif-book text-xl font-bold text-[#2F2822]">글쓰기 연습장</h2>
        <p className="text-sm text-[#2F2822] leading-relaxed">
          짧은 글을 쓰고, 질문을 받고, 고쳐 써요. 고쳐 쓸수록 늘어요. 강사는 글을 대신 고쳐 주지 않고, 고칠 곳에 밑줄을
          긋고 질문만 해요.
        </p>
        <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
          {['오늘의 기술 보기 (2분)', '제약 안에서 쓰기 (7분)', '소리 내어 읽고 스스로 매기기', '질문 받고 고쳐 쓰기'].map(
            (t, i) => (
              <li key={t} className="rounded-xl bg-[#FAF6EE] p-3 text-[#2F2822]">
                <span className="block text-xs font-bold text-[#B35638]">{i + 1}</span>
                {t}
              </li>
            )
          )}
        </ol>
        {unfinished && (
          <button type="button" className={primaryBtn} onClick={() => setOpenId(unfinished.id)}>
            이어서 하기 · {unfinished.title} ({DRAFT_NAMES[unfinished.drafts.length - 1]})
          </button>
        )}
      </section>

      <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-3" aria-label="연습 과제">
        <h3 className="text-lg font-bold text-[#2F2822]">연습 과제 고르기</h3>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {PRACTICE_EXERCISES.map((ex) => {
            const n = countBy(ex.id);
            return (
              <li key={ex.id}>
                <button
                  type="button"
                  onClick={() => start(ex)}
                  className="w-full h-full text-left rounded-xl bg-[#FAF6EE] hover:bg-[#F3ECE0] p-4 space-y-1 cursor-pointer"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-[#2F2822]">{ex.title}</span>
                    {n > 0 && <span className="text-xs font-semibold text-[#3C5B42] whitespace-nowrap">{n}편 씀</span>}
                  </span>
                  <span className="block text-sm text-[#6B5E52]">{ex.skill}</span>
                  <span className="block text-xs text-[#6B5E52]">
                    {ex.rules[0]}
                    {ex.lessonIds.length > 0 && ` · 수업 ${ex.lessonIds.map(lessonLabel).join('·')}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {pieces.length > 0 && (
        <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-3" aria-label="내 연습 글">
          <h3 className="text-lg font-bold text-[#2F2822]">내 연습 글 ({pieces.length})</h3>
          <ul className="divide-y divide-[#EFE7DA]">
            {pieces.slice(0, 30).map((p) => {
              const last = p.drafts[p.drafts.length - 1];
              const marks = [...p.drafts].reverse().find((d) => d.feedback)?.feedback?.marks ?? [];
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(p.id)}
                    className="w-full min-h-11 py-3 text-left flex flex-wrap items-center gap-x-3 gap-y-1 cursor-pointer"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-bold text-[#2F2822] truncate">{p.title}</span>
                      <span className="block text-xs text-[#6B5E52] truncate">{last.text.trim() || '아직 비어 있어요'}</span>
                    </span>
                    <span className="flex flex-wrap gap-1">
                      {marks.map((m) => (
                        <span key={m.criterion} className={`text-xs px-2 py-0.5 rounded-full ${LEVEL_STYLE[m.level]}`}>
                          {PRACTICE_CRITERIA[m.criterion].label} {LEVEL_LABELS[m.level]}
                        </span>
                      ))}
                    </span>
                    <span className="text-xs text-[#6B5E52] whitespace-nowrap">
                      {DRAFT_NAMES[p.drafts.length - 1]}
                      {p.finished ? ' · 끝' : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

interface EditorProps {
  piece: PracticePiece;
  settings: AuthorSettings;
  onUpsert: (piece: PracticePiece) => void;
  onBack: () => void;
  onSaveBook: (book: StoryBook) => Promise<StoryBook>;
  onOpenInWorkshop: (bookId: string) => void;
  onOpenLesson?: (lessonId: string) => void;
  onNotify: (message: string) => void;
}

function PracticeEditor({
  piece,
  settings,
  onUpsert,
  onBack,
  onSaveBook,
  onOpenInWorkshop,
  onOpenLesson,
  onNotify,
}: EditorProps) {
  const exercise = findExercise(piece.exerciseId);
  const lastIdx = piece.drafts.length - 1;
  const [viewIdx, setViewIdx] = useState(lastIdx);
  const [text, setText] = useState(piece.drafts[lastIdx].text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(!piece.drafts[0].text.trim());
  const [compare, setCompare] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const pieceRef = useRef(piece);
  pieceRef.current = piece;

  const current = piece.drafts[lastIdx];
  const editable = viewIdx === lastIdx && !current.feedback && !piece.finished;
  const viewed = piece.drafts[viewIdx];
  const prev = viewIdx > 0 ? piece.drafts[viewIdx - 1] : undefined;

  const saveDraft = (patch: Partial<PracticeDraft>, extra: Partial<PracticePiece> = {}) => {
    const p = pieceRef.current;
    const drafts = p.drafts.map((d, i) => (i === p.drafts.length - 1 ? { ...d, ...patch, savedAt: new Date().toISOString() } : d));
    onUpsert({ ...p, ...extra, drafts });
  };

  // 쓰는 글은 0.8초 쉬면 저장
  useEffect(() => {
    if (!editable || text === pieceRef.current.drafts[pieceRef.current.drafts.length - 1].text) return;
    const t = window.setTimeout(() => saveDraft({ text }), 800);
    return () => window.clearTimeout(t);
  }, [text, editable]); // eslint-disable-line react-hooks/exhaustive-deps

  // 화면을 떠날 때 남은 글 저장, 읽어 주기 멈춤
  useEffect(
    () => () => {
      stopSpeaking();
    },
    []
  );

  const shownText = editable ? text : viewed.text;
  const rules = checkRules(exercise, shownText, piece.drafts[0].text);
  const rhythm = useMemo(() => analyzeStoryRhythm(shownText, 'kindergarten'), [shownText]);
  const selfMarks = viewed.selfMarks;
  const allSelfMarked = exercise.criteria.every((c) => selfMarks[c]);

  const setSelf = (c: PracticeCriterion, level: PracticeLevel) => saveDraft({ selfMarks: { ...current.selfMarks, [c]: level } });

  const toggleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    if (!isSpeechSupported()) {
      onNotify('이 기기에서는 읽어 주기를 쓸 수 없어요. 직접 소리 내어 읽어 보세요.');
      return;
    }
    if (!shownText.trim()) return;
    setSpeaking(true);
    speakSegments({
      text: shownText,
      rate: settings.ttsRate,
      preset: settings.ttsVoicePreset,
      onEnd: () => setSpeaking(false),
      onError: (m) => {
        setSpeaking(false);
        onNotify(m);
      },
    });
  };

  const requestReview = async () => {
    if (!text.trim()) {
      onNotify('글을 먼저 써 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      saveDraft({ text });
      const feedback = await reviewPractice({
        exercise,
        text,
        previousText: lastIdx > 0 ? piece.drafts[lastIdx - 1].text : undefined,
        settings,
      });
      saveDraft({ text, feedback });
      onNotify('강사의 질문이 도착했어요. 저장했어요.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '평을 받지 못했어요. 다시 해 주세요.';
      setError(msg);
      onNotify(msg);
    } finally {
      setBusy(false);
    }
  };

  const startRewrite = () => {
    const p = pieceRef.current;
    if (p.drafts.length >= MAX_PRACTICE_DRAFTS) return;
    const base = p.drafts[p.drafts.length - 1].text;
    const now = new Date().toISOString();
    onUpsert({ ...p, drafts: [...p.drafts, { text: base, savedAt: now, selfMarks: {} }] });
    setText(base);
    setViewIdx(p.drafts.length);
    setCompare(true);
  };

  const finish = () => {
    onUpsert({ ...pieceRef.current, finished: true });
    onNotify('이 연습 글을 마쳤어요. 수고했어요!');
  };

  const sendToWorkshop = async () => {
    const p = pieceRef.current;
    const body = p.drafts[p.drafts.length - 1].text.trim();
    if (!body) return;
    const now = new Date().toISOString();
    const book: StoryBook = {
      id: `book-${Date.now()}`,
      title: exercise.id === 'free' ? '연습장에서 온 원고' : `${exercise.title}에서 시작한 원고`,
      subtitle: '',
      authorName: settings.authorName,
      ageGroup: settings.defaultAgeGroup,
      artStyle: settings.defaultArtStyle,
      theme: '',
      moral: '',
      characterIds: [],
      worldIds: [],
      characterBiblePrompt:
        ART_STYLE_PRESETS.find((s) => s.id === settings.defaultArtStyle)?.promptPrefix ?? 'Warm storybook illustration',
      dedication: '',
      pages: [
        {
          id: `page-${Date.now()}-1`,
          pageNumber: 1,
          text: body,
          sceneDescription: '',
          imagePrompt: '',
          narrationNote: '',
        },
      ],
      createdAt: now,
      updatedAt: now,
      isSample: false,
    };
    try {
      const saved = await onSaveBook(book);
      onUpsert({ ...p, sentToBookId: saved.id });
      onNotify('집필실에 새 원고로 보냈어요. 긴 글은 길잡이 4단계에서 쪽을 나눠요.');
      onOpenInWorkshop(saved.id);
    } catch {
      // 저장 실패 알림은 스토어가 띄움
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted.length > 200 && exercise.id !== 'free' && exercise.id !== 'cut-half') {
      if (!window.confirm('긴 글을 붙여 넣으려고 해요. 직접 쓴 글인가요?\n연습은 내 손으로 쓴 글일 때 실력이 늘어요.')) {
        e.preventDefault();
      }
    }
  };

  const feedback = viewed.feedback;
  const prevMarks = prev?.feedback?.marks ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" className={secondaryBtn} onClick={onBack}>
          <ArrowLeft className="w-4 h-4" />
          연습장
        </button>
        <span className="text-sm text-[#6B5E52] truncate">{piece.title}</span>
      </div>

      {/* 오늘의 기술 */}
      <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-3">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          aria-expanded={showGuide}
          className="w-full flex items-start justify-between gap-3 text-left cursor-pointer"
        >
          <span>
            <span className="block font-serif-book text-xl font-bold text-[#2F2822]">{exercise.title}</span>
            <span className="block text-sm text-[#6B5E52]">{exercise.skill}</span>
          </span>
          <span className="shrink-0 inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-[#6B5E52]">
            {showGuide ? '접기' : '과제 보기'}
            {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>
        <p className="text-base text-[#2F2822] leading-relaxed">{exercise.task}</p>
        <ul className="flex flex-wrap gap-1.5">
          {exercise.rules.map((r) => (
            <li key={r} className="text-xs px-2.5 py-1 rounded-full bg-[#F3ECE0] text-[#6B5E52]">
              {r}
            </li>
          ))}
        </ul>
        {showGuide && (
          <div className="space-y-3 border-t border-[#EFE7DA] pt-3">
            {exercise.goodExample && (
              <div className="rounded-xl bg-[#EAF1EB] p-3 space-y-1">
                <span className="text-xs font-bold text-[#3C5B42]">좋은 예</span>
                <p className="font-serif-book text-base text-[#2F2822] whitespace-pre-line leading-relaxed">
                  {exercise.goodExample}
                </p>
                <p className="text-sm text-[#2F2822]">{exercise.whyGood}</p>
              </div>
            )}
            <div className="rounded-xl bg-[#FCF4DF] p-3 space-y-1">
              <span className="text-xs font-bold text-[#8A6719]">흔한 실수</span>
              <p className="text-sm text-[#2F2822]">{exercise.commonMistake}</p>
            </div>
            <p className="text-sm text-[#6B5E52]">
              이번에 볼 기준:{' '}
              {exercise.criteria.map((c) => `${PRACTICE_CRITERIA[c].label}(${PRACTICE_CRITERIA[c].desc})`).join(', ')}
            </p>
            {onOpenLesson && exercise.lessonIds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {exercise.lessonIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onOpenLesson(id)}
                    className="min-h-11 px-2 text-sm font-semibold text-[#B35638] hover:underline cursor-pointer"
                  >
                    수업 {lessonLabel(id)} 다시 보기
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 쓰기 */}
      <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1" role="tablist" aria-label="판 고르기">
            {piece.drafts.map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={viewIdx === i}
                onClick={() => setViewIdx(i)}
                className={`min-h-11 px-3 rounded-xl text-sm font-bold cursor-pointer ${
                  viewIdx === i ? 'bg-[#F9EAE4] text-[#B35638]' : 'text-[#6B5E52] hover:bg-[#FAF6EE]'
                }`}
              >
                {DRAFT_NAMES[i]}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {viewIdx > 0 && (
              <button
                type="button"
                className={compare ? primaryBtn : secondaryBtn}
                onClick={() => setCompare((v) => !v)}
                aria-pressed={compare}
              >
                앞 판과 나란히
              </button>
            )}
            <button type="button" className={secondaryBtn} onClick={toggleSpeak}>
              {speaking ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {speaking ? '멈춤' : '들어보기'}
            </button>
          </div>
        </div>

        <div className={compare && prev ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : ''}>
          {compare && prev && (
            <div className="rounded-xl bg-[#FAF6EE] p-3 space-y-1">
              <span className="text-xs font-bold text-[#6B5E52]">{DRAFT_NAMES[viewIdx - 1]}</span>
              <Highlighted text={prev.text} quotes={prev.feedback?.underlines.map((u) => u.quote) ?? []} />
            </div>
          )}
          <div className="space-y-1">
            {compare && prev && <span className="text-xs font-bold text-[#B35638]">{DRAFT_NAMES[viewIdx]}</span>}
            {editable ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onPaste={onPaste}
                rows={10}
                placeholder={exercise.placeholder}
                aria-label={`${DRAFT_NAMES[viewIdx]} 쓰기`}
                className="w-full manuscript-paper rounded-xl border border-[#E8DFD1] px-4 py-3 font-serif-book text-base sm:text-lg text-[#2F2822] focus:outline-none focus:border-[#D97757]"
              />
            ) : (
              <div className="rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-4 py-3">
                <Highlighted text={viewed.text} quotes={feedback?.underlines.map((u) => u.quote) ?? []} />
              </div>
            )}
          </div>
        </div>

        {/* 제약 자동 점검 */}
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[#6B5E52]" role="status">
          <span className={exercise.maxChars && rules.chars > exercise.maxChars ? 'text-[#B35638] font-bold' : ''}>
            {rules.chars}자{exercise.maxChars ? ` / ${exercise.maxChars}자 안` : ''}
          </span>
          {rules.halfTarget !== undefined && viewIdx > 0 && (
            <span className={rules.chars > rules.halfTarget ? 'text-[#B35638] font-bold' : 'text-[#3C5B42] font-bold'}>
              반으로 줄이기 목표 {rules.halfTarget}자
            </span>
          )}
          {exercise.id === 'spread14' && <span>{rules.lines}줄 / 14줄</span>}
          <span>읽는 데 약 {rhythm.estimatedReadSeconds}초</span>
          {rules.bannedFound.length > 0 && (
            <span className="text-[#B35638] font-bold">쓰지 않기로 한 말: {rules.bannedFound.join(', ')}</span>
          )}
        </p>

        {/* 스스로 매기기 */}
        {viewIdx === lastIdx && !piece.finished && (
          <div className="space-y-2 border-t border-[#EFE7DA] pt-4">
            <h4 className="text-sm font-bold text-[#2F2822]">
              소리 내어 읽고, 먼저 스스로 매겨 보세요 {current.feedback ? '(강사 평과 비교해요)' : ''}
            </h4>
            {exercise.criteria.map((c) => (
              <div key={c} className="flex flex-wrap items-center gap-2">
                <span className="w-28 shrink-0 text-sm text-[#2F2822]">{PRACTICE_CRITERIA[c].label}</span>
                {(['notyet', 'almost', 'good'] as PracticeLevel[]).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    disabled={Boolean(current.feedback)}
                    aria-pressed={current.selfMarks[c] === lv}
                    onClick={() => setSelf(c, lv)}
                    className={`min-h-11 px-3 rounded-xl text-sm font-semibold cursor-pointer disabled:cursor-default ${
                      current.selfMarks[c] === lv ? LEVEL_STYLE[lv] + ' ring-2 ring-[#D97757]' : 'bg-[#FAF6EE] text-[#6B5E52]'
                    }`}
                  >
                    {LEVEL_LABELS[lv]}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-[#F9EAE4] px-3 py-2 text-sm text-[#B35638]" role="alert">
            {error}
          </p>
        )}

        {editable && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primaryBtn}
              disabled={busy || !text.trim() || !allSelfMarked}
              onClick={() => void requestReview()}
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? '강사가 읽고 있어요…' : !allSelfMarked ? '내 평가를 먼저 골라 주세요' : '강사에게 질문 받기'}
            </button>
            {lastIdx > 0 && (
              <span className="text-xs text-[#6B5E52]">팁: 고쳐 쓴 글은 하룻밤 묵혔다가 평을 받으면 더 잘 보여요.</span>
            )}
          </div>
        )}
      </section>

      {/* 강사의 평 */}
      {feedback && (
        <section className="atelier-card rounded-2xl p-4 sm:p-5 space-y-4" aria-label="강사의 평">
          <h3 className="text-lg font-bold text-[#2F2822]">
            {DRAFT_NAMES[viewIdx]}에 대한 강사의 질문
            {feedback.generatedBy === 'demo' && <span className="text-xs font-normal text-[#6B5E52]"> (체험판)</span>}
          </h3>

          <ul className="space-y-3">
            {feedback.marks.map((m) => {
              const mine = viewed.selfMarks[m.criterion];
              const before = prevMarks.find((x) => x.criterion === m.criterion);
              return (
                <li key={m.criterion} className="rounded-xl bg-[#FAF6EE] p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#2F2822]">{PRACTICE_CRITERIA[m.criterion].label}</span>
                    {before && (
                      <span className="text-xs text-[#6B5E52]">
                        {LEVEL_LABELS[before.level]} →
                      </span>
                    )}
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${LEVEL_STYLE[m.level]}`}>
                      강사 {LEVEL_LABELS[m.level]}
                    </span>
                    {mine && (
                      <span className="text-xs text-[#6B5E52]">
                        내 평가 {LEVEL_LABELS[mine]}
                        {mine === m.level ? ' · 같아요' : ''}
                      </span>
                    )}
                  </div>
                  {m.note && <p className="text-sm text-[#2F2822] leading-relaxed">{m.note}</p>}
                </li>
              );
            })}
          </ul>

          {feedback.praise && (
            <p className="text-sm text-[#2F2822] leading-relaxed">
              <strong className="text-[#3C5B42]">잘한 점 · </strong>
              {feedback.praise}
            </p>
          )}

          {feedback.underlines.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[#2F2822]">밑줄 친 곳과 질문</h4>
              <ol className="space-y-3">
                {feedback.underlines.map((u, i) => (
                  <li key={i} className="space-y-1">
                    {u.quote && (
                      <p className="font-serif-book text-base text-[#2F2822] border-l-4 border-[#EED9A1] pl-3">“{u.quote}”</p>
                    )}
                    <p className="text-base text-[#2F2822] leading-relaxed pl-3">→ {u.question}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {feedback.nextFocus && (
            <p className="rounded-xl bg-[#FCF4DF] p-3 text-sm text-[#2F2822]">
              <strong className="text-[#8A6719]">다음 판에서 하나만 · </strong>
              {feedback.nextFocus}
            </p>
          )}

          {viewIdx === lastIdx && (
            <div className="flex flex-wrap gap-2 border-t border-[#EFE7DA] pt-4">
              {!piece.finished && piece.drafts.length < MAX_PRACTICE_DRAFTS && (
                <button type="button" className={primaryBtn} onClick={startRewrite}>
                  {DRAFT_NAMES[piece.drafts.length]} 고쳐 쓰기
                </button>
              )}
              {!piece.finished && (
                <button type="button" className={secondaryBtn} onClick={finish}>
                  여기서 마치기
                </button>
              )}
              <button type="button" className={secondaryBtn} onClick={() => void sendToWorkshop()}>
                <Send className="w-4 h-4" />
                {piece.sentToBookId ? '집필실로 한 번 더 보내기' : '집필실 새 원고로 보내기'}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
