import { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lightbulb,
  MessageSquareHeart,
  Sparkles,
} from 'lucide-react';
import { CURRICULUM_LESSONS, STAGE_META } from '../../data/curriculum';
import { coachLessonPractice } from '../../services/aiService';
import type {
  AuthorSettings,
  GraduationNote,
  Lesson,
  LessonNote,
  LessonProgress,
  StoryBook,
  StudioSeedDraft,
} from '../../types';
import { GraduationNotePanel } from './GraduationNotePanel';
import { PracticeExtras } from './PracticeExtras';

interface AcademyViewProps {
  lessonProgress: Record<string, LessonProgress>;
  settings: AuthorSettings;
  onSaveLessonWork: (
    lessonId: string,
    patch: Partial<Omit<LessonProgress, 'lessonId'>>
  ) => Promise<void>;
  onStartStudioWithSeed: (seed: StudioSeedDraft) => void;
  onNotify: (message: string) => void;
  lessonNotes: Record<string, LessonNote>;
  graduation: GraduationNote;
  books: StoryBook[];
  onUpdateLessonNote: (lessonId: string, updater: (prev: LessonNote) => LessonNote) => void;
  onUpdateGraduation: (updater: (prev: GraduationNote) => GraduationNote) => void;
  onSaveBook: (book: StoryBook) => Promise<StoryBook>;
  onOpenInWorkshop: (bookId: string) => void;
  /** 처음 열어 둘 강 */
  initialLessonId?: string;
  /** 이 강의 기술을 연습장에서 더 연습하기 */
  onPracticeLesson?: (lessonId: string, text: string) => void;
}

type TrackFilter = 'all' | 'picture-book' | 'chapter-story';

const TRACK_LABELS: Record<Lesson['track'], string> = {
  all: '공통 핵심',
  'picture-book': '영유아 그림책',
  'chapter-story': '초등 창작동화',
};

export function AcademyView({
  lessonProgress,
  settings,
  onSaveLessonWork,
  onStartStudioWithSeed,
  onNotify,
  lessonNotes,
  graduation,
  books,
  onUpdateLessonNote,
  onUpdateGraduation,
  onSaveBook,
  onOpenInWorkshop,
  initialLessonId,
  onPracticeLesson,
}: AcademyViewProps) {
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    initialLessonId && CURRICULUM_LESSONS.some((l) => l.id === initialLessonId)
      ? initialLessonId
      : CURRICULUM_LESSONS[0].id
  );
  const [coachingLoading, setCoachingLoading] = useState(false);
  const [showSampleAnswer, setShowSampleAnswer] = useState(false);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const filteredLessons = useMemo(() => {
    if (trackFilter === 'all') return CURRICULUM_LESSONS;
    return CURRICULUM_LESSONS.filter(
      (l) => l.track === 'all' || l.track === trackFilter
    );
  }, [trackFilter]);

  const currentLesson =
    CURRICULUM_LESSONS.find((l) => l.id === selectedLessonId) ??
    filteredLessons[0] ??
    CURRICULUM_LESSONS[0];

  const currentProgress = lessonProgress[currentLesson.id];
  const practiceText = currentProgress?.practiceText ?? '';
  const isCompleted = Boolean(currentProgress?.completed);
  const stageInfo = STAGE_META.find((s) => s.stage === currentLesson.stage);

  const handleRequestCoaching = async () => {
    if (!practiceText.trim()) {
      onNotify('먼저 실습 칸에 한두 문장이라도 적어 보세요!');
      return;
    }
    setCoachingLoading(true);
    try {
      const feedback = await coachLessonPractice({
        lessonTitle: currentLesson.title,
        practicePrompt: currentLesson.practicePrompt,
        userAnswer: practiceText,
        demoFeedback: currentLesson.demoCoachFeedback,
        settings,
      });
      await onSaveLessonWork(currentLesson.id, { lastFeedback: feedback });
      onNotify('수석 편집자의 따뜻한 코칭이 도착했어요!');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '첨삭 요청 중 문제가 생겼어요.'
      );
    } finally {
      setCoachingLoading(false);
    }
  };

  const handleToggleComplete = async () => {
    const nextState = !isCompleted;
    // 수료 기준: 아래 실습 칸에 직접 50자 이상 써 보기
    if (nextState && practiceText.trim().length < 50) {
      onNotify(
        `수료하려면 아래 실습 칸에 직접 50자 이상 써 보세요. (지금 ${practiceText.trim().length}자)`
      );
      return;
    }
    await onSaveLessonWork(currentLesson.id, { completed: nextState });
    onNotify(
      nextState
        ? `${currentLesson.order}강 학습 완료! 한 걸음 더 멋진 동화 작가가 되셨어요.`
        : `${currentLesson.order}강 완료 표시를 해제했어요.`
    );
  };

  return (
    <div className="space-y-6">
      {/* 상단 헤더 & 트랙 필터 */}
      <div className="atelier-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-[#6E8B74] uppercase tracking-wider">
            동화 아카데미 · {STAGE_META.length}단계 {CURRICULUM_LESSONS.length}강 커리큘럼
          </span>
          <h2 className="text-2xl font-bold font-serif-book text-[#2F2822] mt-1">
            왕초보부터 등단 준비까지, 다정한 작법 수업
          </h2>
          <p className="text-sm text-[#6B5E52] mt-1">
            읽고 바로 실습한 글이 내 첫 동화의 씨앗이 됩니다.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `전체 ${CURRICULUM_LESSONS.length}강` },
              { id: 'picture-book', label: '영유아 그림책 중심' },
              { id: 'chapter-story', label: '초등 저학년 동화 중심' },
            ] as { id: TrackFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTrackFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                trackFilter === tab.id
                  ? 'bg-[#6E8B74] text-white'
                  : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52] hover:bg-[#F3ECE0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <GraduationNotePanel
        graduation={graduation}
        lessonProgress={lessonProgress}
        books={books}
        settings={settings}
        onUpdateGraduation={onUpdateGraduation}
        onSaveBook={onSaveBook}
        onOpenInWorkshop={onOpenInWorkshop}
        onSelectLesson={(id) => {
          setTrackFilter('all');
          setSelectedLessonId(id);
          setShowSampleAnswer(false);
        }}
        onNotify={onNotify}
      />

      {/* 모바일 전용 커리큘럼 목차 토글 */}
      <div className="xl:hidden">
        <button
          type="button"
          onClick={() => setMobileTocOpen((v) => !v)}
          className="w-full atelier-card rounded-2xl px-4 py-3 flex items-center justify-between text-xs font-bold text-[#2F2822] cursor-pointer"
        >
          <span>
            전체 {CURRICULUM_LESSONS.length}강 목차 ({currentLesson.order}강 · {currentLesson.title})
          </span>
          {mobileTocOpen ? (
            <ChevronUp className="w-4 h-4 text-[#6B5E52]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#6B5E52]" />
          )}
        </button>
      </div>

      {/* 본문: 좌측 커리큘럼 목차 + 우측 레슨 리더 & 워크시트 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 좌측 목차 */}
        <aside
          className={`${
            mobileTocOpen ? 'block' : 'hidden xl:block'
          } xl:col-span-4 atelier-card rounded-3xl p-4 space-y-4`}
        >
          {STAGE_META.map((stage) => {
            const stageLessons = filteredLessons.filter(
              (l) => l.stage === stage.stage
            );
            if (stageLessons.length === 0) return null;

            return (
              <div key={stage.stage} className="space-y-2">
                <div className="px-2 pt-1 flex items-center justify-between">
                  <span
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full text-white whitespace-nowrap shrink-0"
                    style={{ backgroundColor: stage.color }}
                  >
                    {stage.badge}
                  </span>
                  <span className="text-[11px] text-[#8B7B6B]">{stage.title}</span>
                </div>
                <div className="space-y-1.5">
                  {stageLessons.map((lesson) => {
                    const active = lesson.id === currentLesson.id;
                    const done = Boolean(lessonProgress[lesson.id]?.completed);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => {
                          setSelectedLessonId(lesson.id);
                          setShowSampleAnswer(false);
                        }}
                        className={`w-full text-left px-3.5 py-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                          active
                            ? 'bg-[#F9EAE4] border-[#D97757] shadow-xs'
                            : 'bg-[#FAF6EE]/60 border-transparent hover:bg-[#FAF6EE] hover:border-[#E8DFD1]'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold mt-0.5 ${
                            done
                              ? 'bg-[#6E8B74] text-white'
                              : active
                              ? 'bg-[#D97757] text-white'
                              : 'bg-[#E8DFD1] text-[#6B5E52]'
                          }`}
                        >
                          {done ? '✓' : lesson.order}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#2F2822] leading-snug">
                            {lesson.title}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#8B7B6B]">
                            <span>{TRACK_LABELS[lesson.track]}</span>
                            <span>·</span>
                            <span>{lesson.durationMinutes}분</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>

        {/* 우측 강의 상세 & 실습 워크시트 */}
        <div className="xl:col-span-8 space-y-6">
          <article className="atelier-card rounded-3xl p-6 sm:p-8 space-y-7">
            {/* 강의 타이틀 */}
            <div className="border-b border-[#EFE7DA] pb-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="text-xs font-bold px-3 py-1 rounded-full text-white"
                    style={{ backgroundColor: stageInfo?.color ?? '#6E8B74' }}
                  >
                    {currentLesson.order}강 · {stageInfo?.title}
                  </span>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]">
                    {TRACK_LABELS[currentLesson.track]}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-[#8B7B6B]">
                    <Clock className="w-3.5 h-3.5" />
                    약 {currentLesson.durationMinutes}분
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleToggleComplete}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    isCompleted
                      ? 'bg-[#6E8B74] text-white'
                      : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#2F2822] hover:bg-[#EAF1EB]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isCompleted ? '수료 완료!' : '이 강의 수료 표시'}</span>
                </button>
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold font-serif-book text-[#2F2822]">
                {currentLesson.title}
              </h3>
              <p className="text-sm sm:text-base text-[#6B5E52]">
                {currentLesson.subtitle} — {currentLesson.summary}
              </p>
            </div>

            {/* 핵심 원리 섹션 */}
            <div className="space-y-5">
              {currentLesson.sections.map((sec, idx) => (
                <div
                  key={`${currentLesson.id}-sec-${idx}`}
                  className="rounded-2xl bg-[#FAF6EE]/70 border border-[#EFE7DA] p-5 space-y-2.5"
                >
                  <h4 className="font-serif-book font-bold text-lg text-[#2F2822] flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-[#D97757]/15 text-[#D97757] text-xs font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    {sec.heading}
                  </h4>
                  <p className="text-sm sm:text-[15px] text-[#2F2822] leading-[1.85] whitespace-pre-line">
                    {sec.body}
                  </p>
                  {sec.tip && (
                    <div className="pt-2 flex items-start gap-2 text-xs text-[#44634A] bg-[#EAF1EB]/80 rounded-xl px-3.5 py-2.5">
                      <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{sec.tip}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* 연령별 비교 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#FCF4DF]/55 border border-[#EED9A1] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#8A6719]">
                  {currentLesson.ageLabels?.toddler ?? '영유아 그림책(만 2~4세) 적용 팁'}
                </div>
                <p className="text-xs sm:text-sm text-[#2F2822] leading-relaxed">
                  {currentLesson.ageComparison.toddler}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F0EDF6]/70 border border-[#DDD5EB] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#675785]">
                  {currentLesson.ageLabels?.elementary ?? '초등 저학년 동화(7~10세) 적용 팁'}
                </div>
                <p className="text-xs sm:text-sm text-[#2F2822] leading-relaxed">
                  {currentLesson.ageComparison.elementary}
                </p>
              </div>
            </div>

            {/* Before / After 원고 비교 */}
            <div className="rounded-2xl border border-[#E8DFD1] overflow-hidden">
              <div className="bg-[#FAF6EE] px-5 py-3 border-b border-[#E8DFD1]">
                <div className="text-xs font-bold text-[#D97757]">
                  실제 원고 Before &amp; After
                </div>
                <p className="text-xs text-[#6B5E52] mt-0.5">
                  {currentLesson.beforeAfter.context}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E8DFD1]">
                <div className="p-4 bg-[#FFFDF9] space-y-2">
                  <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-[#EFE7DA] text-[#6B5E52]">
                    아쉬운 초안 (Before)
                  </span>
                  <p className="font-serif-book text-sm text-[#6B5E52] leading-relaxed">
                    {currentLesson.beforeAfter.before}
                  </p>
                </div>
                <div className="p-4 bg-[#EAF1EB]/35 space-y-2">
                  <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-[#6E8B74] text-white">
                    살아나는 문장 (After)
                  </span>
                  <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed">
                    {currentLesson.beforeAfter.after}
                  </p>
                </div>
              </div>
              <div className="px-5 py-3 bg-[#FAF6EE]/60 border-t border-[#E8DFD1] text-xs text-[#2F2822]">
                <strong className="text-[#44634A]">왜 더 좋아졌을까요?</strong>{' '}
                {currentLesson.beforeAfter.reason}
              </div>
            </div>

            {/* 편집자 비밀 노트 */}
            <div className="rounded-2xl bg-[#F9EAE4]/60 border border-[#ECCAC0] px-5 py-4 flex items-start gap-3">
              <BookOpenCheck className="w-5 h-5 text-[#D97757] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-[#B35638]">
                  수석 편집자의 비밀 노트
                </div>
                <p className="text-sm text-[#2F2822] mt-1 leading-relaxed">
                  {currentLesson.editorSecret}
                </p>
              </div>
            </div>
          </article>

          {/* 실전 실습 워크시트 */}
          <section className="atelier-card rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-[#D97757]">
                  오늘의 실전 워크시트
                </span>
                <h4 className="font-serif-book font-bold text-xl text-[#2F2822] mt-0.5">
                  {currentLesson.practiceTitle}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowSampleAnswer((v) => !v)}
                className="text-xs font-semibold text-[#6B5E52] hover:text-[#2F2822] underline cursor-pointer"
              >
                {showSampleAnswer ? '예시 답안 접기' : '모범 예시 살짝 보기'}
              </button>
            </div>

            <p className="text-sm text-[#2F2822] bg-[#FAF6EE] border border-[#E8DFD1] rounded-2xl p-4 leading-relaxed">
              {currentLesson.practicePrompt}
            </p>

            {showSampleAnswer && (
              <div className="rounded-2xl bg-[#FCF4DF]/60 border border-[#EED9A1] p-4 text-sm text-[#2F2822] space-y-1">
                <div className="text-xs font-bold text-[#8A6719]">모범 작성 예시</div>
                <p className="font-serif-book leading-relaxed whitespace-pre-line">
                  {currentLesson.sampleAnswer}
                </p>
              </div>
            )}

            <textarea
              rows={5}
              value={practiceText}
              onChange={(e) =>
                void onSaveLessonWork(currentLesson.id, {
                  practiceText: e.target.value,
                })
              }
              placeholder={currentLesson.practicePlaceholder}
              className="w-full rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 text-sm font-serif-book text-[#2F2822] leading-relaxed focus:outline-none focus:border-[#D97757]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#8B7B6B]">
                작성하시는 글은 브라우저에 자동으로 저장됩니다.
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRequestCoaching}
                  disabled={coachingLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <MessageSquareHeart className="w-4 h-4" />
                  <span>
                    {coachingLoading ? '편집자가 읽는 중...' : 'AI 편집자 코칭 받기'}
                  </span>
                </button>
                {!currentLesson.hideStudioSeed && (
                <button
                  type="button"
                  title="AI가 이 씨앗으로 동화를 써 줘요. 보면서 이야기 짜는 법을 익혀 보세요."
                  onClick={() =>
                    onStartStudioWithSeed({
                      topic: practiceText.trim() || currentLesson.sampleAnswer,
                      ageGroup:
                        currentLesson.track === 'chapter-story'
                          ? 'elementary'
                          : currentLesson.track === 'picture-book'
                          ? 'toddler'
                          : settings.defaultAgeGroup,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-11 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>이 아이디어로 AI 동화 만들어 보기</span>
                </button>
                )}
              </div>
            </div>

            <PracticeExtras
              key={currentLesson.id}
              lesson={currentLesson}
              practiceText={practiceText}
              note={lessonNotes[currentLesson.id]}
              inGraduation={Boolean(graduation.entries[currentLesson.id])}
              onUpdateNote={(updater) => onUpdateLessonNote(currentLesson.id, updater)}
              onAddToGraduation={() => {
                const text = practiceText.trim();
                if (!text) {
                  onNotify('먼저 실습 칸에 글을 써 주세요.');
                  return;
                }
                onUpdateGraduation((prev) => ({
                  ...prev,
                  entries: {
                    ...prev.entries,
                    [currentLesson.id]: { text, addedAt: new Date().toISOString() },
                  },
                }));
                onNotify(`${currentLesson.order}강 글을 졸업 작품 노트에 담았어요.`);
              }}
              onRestoreText={(text) =>
                void onSaveLessonWork(currentLesson.id, { practiceText: text })
              }
              onNotify={onNotify}
            />

            {onPracticeLesson && (
              <div className="rounded-xl bg-[#FAF6EE] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#2F2822]">
                  이 기술은 고쳐 쓸수록 늘어요. 연습장에서 짧게 쓰고, 질문 받고, 고쳐 써 보세요.
                </p>
                <button
                  type="button"
                  onClick={() => onPracticeLesson(currentLesson.id, practiceText)}
                  className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE] text-[#2F2822] text-sm font-semibold cursor-pointer"
                >
                  연습장에서 더 연습하기
                </button>
              </div>
            )}

            {currentProgress?.lastFeedback && (
              <div className="rounded-2xl bg-[#EAF1EB]/75 border border-[#C9DEC9] p-5 space-y-2">
                <div className="text-xs font-bold text-[#3C5B42] flex items-center gap-1.5">
                  <MessageSquareHeart className="w-4 h-4" />
                  수석 편집자의 다정한 첨삭
                </div>
                <p className="text-sm text-[#2F2822] whitespace-pre-line leading-relaxed">
                  {currentProgress.lastFeedback}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
