import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Feather,
  GraduationCap,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { AGE_GROUP_META } from '../../data/artStyles';
import { DAILY_PROMPTS } from '../../data/expressions';
import { CURRICULUM_LESSONS, LESSON_COUNT, STAGE_COUNT } from '../../data/curriculum';
import type {
  AuthorBadge,
  DailyEntry,
  LessonProgress,
  NavTab,
  StoryBook,
  StudioSeedDraft,
} from '../../types';
import { DailyTenMinutes } from './DailyTenMinutes';
import { ReviewCards } from './ReviewCards';

interface AtelierHomeProps {
  authorName: string;
  books: StoryBook[];
  badges: AuthorBadge[];
  completedLessonCount: number;
  totalLessonCount: number;
  characterCount: number;
  worldCount: number;
  onNavigate: (tab: NavTab) => void;
  onStartStudioWithSeed: (seed: StudioSeedDraft) => void;
  onOpenBook: (book: StoryBook) => void;
  onEditBook: (bookId: string) => void;
  lessonProgress: Record<string, LessonProgress>;
  daily: DailyEntry[];
  onAddDaily: (entry: DailyEntry) => void;
  onRemoveDaily: (id: string) => void;
  onNotify: (message: string) => void;
  onPolishDaily?: (text: string) => void;
}

export function AtelierHome({
  authorName,
  books,
  badges,
  completedLessonCount,
  totalLessonCount,
  characterCount,
  worldCount,
  onNavigate,
  onStartStudioWithSeed,
  onOpenBook,
  onEditBook,
  lessonProgress,
  daily,
  onAddDaily,
  onRemoveDaily,
  onNotify,
  onPolishDaily,
}: AtelierHomeProps) {
  // 이어 쓰기: 가장 최근에 고친 내 원고, 가장 최근에 손댄 강의
  const lastBook = [...books]
    .filter((b) => !b.isSample)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const lastProgress = Object.values(lessonProgress)
    .filter((p) => p.practiceText.trim() || p.completed)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const nextLesson =
    CURRICULUM_LESSONS.find((l) => !lessonProgress[l.id]?.completed) ?? null;
  const lessonToContinue = lastProgress && !lessonProgress[lastProgress.lessonId]?.completed
    ? CURRICULUM_LESSONS.find((l) => l.id === lastProgress.lessonId) ?? nextLesson
    : nextLesson;

  const [promptIdx, setPromptIdx] = useState(() =>
    new Date().getDate() % DAILY_PROMPTS.length
  );

  const currentPrompt = DAILY_PROMPTS[promptIdx % DAILY_PROMPTS.length];
  const progressPct =
    totalLessonCount > 0
      ? Math.round((completedLessonCount / totalLessonCount) * 100)
      : 0;
  const recentBooks = books.slice(0, 4);

  const cyclePrompt = () => {
    setPromptIdx((prev) => (prev + 1) % DAILY_PROMPTS.length);
  };

  return (
    <div className="space-y-8">
      {/* 이어 쓰기 */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-label="이어 하기">
        <button
          type="button"
          onClick={() => (lastBook ? onEditBook(lastBook.id) : onNavigate('workshop'))}
          className="atelier-card rounded-2xl p-4 text-left flex items-center gap-3 hover:border-[#D97757] cursor-pointer min-h-[72px]"
        >
          <span className="w-10 h-10 rounded-xl bg-[#F9EAE4] text-[#D97757] flex items-center justify-center shrink-0">
            <Feather className="w-5 h-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-[#B35638]">이어 쓰기</span>
            <span className="block font-serif-book font-bold text-base text-[#2F2822] truncate">
              {lastBook ? `《${lastBook.title}》` : '새 원고지 펼치기'}
            </span>
            {lastBook && (
              <span className="block text-[11px] text-[#6B5E52] truncate">
                {lastBook.pages.length}쪽 · {lastBook.pages.find((p) => !p.text.trim()) ? '빈 쪽이 남았어요' : '퇴고 중'}
              </span>
            )}
          </span>
          <ArrowRight className="w-4 h-4 text-[#B35638] shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('academy')}
          className="atelier-card rounded-2xl p-4 text-left flex items-center gap-3 hover:border-[#6E8B74] cursor-pointer min-h-[72px]"
        >
          <span className="w-10 h-10 rounded-xl bg-[#EAF1EB] text-[#44634A] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-[#44634A]">이어 배우기</span>
            <span className="block font-serif-book font-bold text-base text-[#2F2822] truncate">
              {lessonToContinue ? `${lessonToContinue.order}강 · ${lessonToContinue.title}` : '모든 강의를 수료했어요'}
            </span>
            <span className="block text-[11px] text-[#6B5E52]">
              {completedLessonCount}/{totalLessonCount}강 수료
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-[#44634A] shrink-0" />
        </button>
      </section>

      {/* 히어로 배너 */}
      <section className="atelier-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between space-y-6 bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F7EDE0]">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F9EAE4] border border-[#ECCAC0] text-xs font-semibold text-[#B35638]">
              <Sparkles className="w-3.5 h-3.5" />
              오늘도 빛나는 이야기 한 편
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-serif-book text-[#2F2822] leading-snug">
              어서 오세요,{' '}
              {authorName.trim().endsWith('작가')
                ? `${authorName.trim()}님.`
                : `${authorName.trim()} 작가님.`}
              <br />
              오늘은 어떤 마음을 동화로 피워볼까요?
            </h2>
            <p className="text-sm sm:text-base text-[#6B5E52] leading-relaxed">
              단계별 동화 작법 수업으로 기초부터 등단 준비까지 다지고, 집필실에서
              내 문장으로 첫 원고를 완성해 보세요.
            </p>
          </div>

          {/* 오늘의 한 줄 영감 */}
          <div className="rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#6E8B74] flex items-center gap-1.5">
                <Feather className="w-3.5 h-3.5" />
                오늘의 한 줄 글감
              </span>
              <button
                type="button"
                onClick={cyclePrompt}
                className="inline-flex items-center gap-1 text-xs text-[#6B5E52] hover:text-[#2F2822] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>다른 글감 보기</span>
              </button>
            </div>
            <p className="font-serif-book text-base sm:text-lg text-[#2F2822] leading-relaxed">
              “{currentPrompt}”
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onStartStudioWithSeed({ topic: currentPrompt })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>이 글감으로 바로 동화 만들기</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('academy')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-[#2F2822] text-xs font-medium cursor-pointer transition-colors"
              >
                <span>오늘의 작법 수업 듣기</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#F4EDE1]">
          <img
            src="/illustrations/hero-atelier.png"
            alt="따뜻한 햇살이 드는 별숲 아틀리에 책상과 펼쳐진 그림책"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#2F2822]/65 via-[#2F2822]/25 to-transparent text-white">
            <p className="font-hand text-lg leading-tight">
              “아이의 마음속 별을 켜는 가장 다정한 마법, 동화”
            </p>
          </div>
        </div>
      </section>

      {/* 4대 빠른 시작 카드 */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('academy')}
          className="atelier-card rounded-2xl p-5 text-left hover:border-[#6E8B74] hover:-translate-y-0.5 transition-all cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#EAF1EB] text-[#44634A] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <GraduationCap className="w-5 h-5" />
          </div>
          <h3 className="font-serif-book font-bold text-base text-[#2F2822]">
            동화 아카데미
          </h3>
          <p className="mt-1 text-xs text-[#6B5E52] leading-relaxed">
            그림책·초등 동화부터 등단 준비, 첫 투고까지 {STAGE_COUNT}단계 {LESSON_COUNT}강 실습 &amp; 편집자 첨삭
          </p>
          <div className="mt-3 text-xs font-semibold text-[#44634A] flex items-center gap-1">
            <span>수업실 가기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('studio')}
          className="atelier-card rounded-2xl p-5 text-left hover:border-[#D97757] hover:-translate-y-0.5 transition-all cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F9EAE4] text-[#D97757] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Sparkles className="w-5 h-5" />
          </div>
          <h3 className="font-serif-book font-bold text-base text-[#2F2822]">
            동화 스튜디오
          </h3>
          <p className="mt-1 text-xs text-[#6B5E52] leading-relaxed">
            주제와 화풍만 고르면 이야기와 일관된 삽화가 한 번에 피어나요
          </p>
          <div className="mt-3 text-xs font-semibold text-[#D97757] flex items-center gap-1">
            <span>새 동화 피우기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('workshop')}
          className="atelier-card rounded-2xl p-5 text-left hover:border-[#8E7FA8] hover:-translate-y-0.5 transition-all cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F0EDF6] text-[#675785] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Feather className="w-5 h-5" />
          </div>
          <h3 className="font-serif-book font-bold text-base text-[#2F2822]">
            집필실
          </h3>
          <p className="mt-1 text-xs text-[#6B5E52] leading-relaxed">
            원고지 집필, 원고지 매수 확인, 소리 내어 읽기 점검, 의성어·의태어 보물상자
          </p>
          <div className="mt-3 text-xs font-semibold text-[#675785] flex items-center gap-1">
            <span>원고지 펼치기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('world')}
          className="atelier-card rounded-2xl p-5 text-left hover:border-[#E5B85B] hover:-translate-y-0.5 transition-all cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#FCF4DF] text-[#9A6F18] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="font-serif-book font-bold text-base text-[#2F2822]">
            캐릭터 &amp; 세계관 카드집
          </h3>
          <p className="mt-1 text-xs text-[#6B5E52] leading-relaxed">
            나만의 주인공 {characterCount}명, 세계관 {worldCount}곳으로 시리즈 연작 쓰기
          </p>
          <div className="mt-3 text-xs font-semibold text-[#9A6F18] flex items-center gap-1">
            <span>카드집 열기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>
      </section>

      {/* 오늘의 10분 · 복습 카드 */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 items-start">
        <div className="xl:col-span-3">
          <DailyTenMinutes
            daily={daily}
            onAdd={onAddDaily}
            onRemove={onRemoveDaily}
            onNotify={onNotify}
            onPolish={onPolishDaily}
          />
        </div>
        <div className="xl:col-span-2">
          <ReviewCards lessonProgress={lessonProgress} onGoAcademy={() => onNavigate('academy')} />
        </div>
      </div>

      {/* 성장 트래커 & 배지 */}
      <section className="atelier-card rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FCF4DF] text-[#9A6F18] flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif-book font-bold text-lg text-[#2F2822]">
                작가님의 성장 발자취
              </h3>
              <p className="text-xs text-[#6B5E52]">
                아카데미 수료율 {progressPct}% ({completedLessonCount}/{totalLessonCount}강) ·
                서재 동화책 총 {books.length}권
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97757] hover:underline cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>내 서재 전체 보기</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7 gap-3">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`rounded-2xl border p-3.5 text-center transition-all ${
                badge.earned
                  ? 'bg-[#FFFDF9] border-[#E5B85B] shadow-xs'
                  : 'bg-[#FAF6EE]/60 border-[#E8DFD1] opacity-60'
              }`}
            >
              <div className="text-2xl mb-1.5">{badge.icon}</div>
              <div className="text-xs font-bold text-[#2F2822]">{badge.title}</div>
              <p className="mt-1 text-[11px] text-[#6B5E52] leading-snug">
                {badge.description}
              </p>
              <span
                className={`inline-block mt-2 text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  badge.earned
                    ? 'bg-[#FCF4DF] text-[#8A6719]'
                    : 'bg-[#EFE7DA] text-[#8B7B6B]'
                }`}
              >
                {badge.earned ? '획득 완료' : '도전 중'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 최근 동화책 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-serif-book font-bold text-xl text-[#2F2822]">
              서재에 놓인 이야기들
            </h3>
            <p className="text-xs text-[#6B5E52]">
              모범 샘플 동화를 소리 내어 읽어 보거나 내 작품으로 이어 써 보세요
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-xs font-semibold text-[#6B5E52] hover:text-[#2F2822] cursor-pointer"
          >
            모두 보기 →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {recentBooks.map((book) => {
            const ageMeta = AGE_GROUP_META[book.ageGroup] ?? AGE_GROUP_META.kindergarten;
            return (
              <div
                key={book.id}
                className="atelier-card rounded-2xl overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  <div className="aspect-[4/3] bg-[#F3ECE0] relative overflow-hidden">
                    {book.coverImageUrl || book.pages[0]?.imageUrl ? (
                      <img
                        src={book.coverImageUrl || book.pages[0]?.imageUrl}
                        alt={book.title}
                        className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#8B7B6B]">
                        표지 준비 중
                      </div>
                    )}
                    <span className="absolute top-2.5 left-2.5 text-[11px] px-2.5 py-0.5 rounded-full bg-[#FFFDF9]/90 border border-[#E8DFD1] text-[#2F2822] font-medium">
                      {ageMeta.label}
                    </span>
                    {book.isSample && (
                      <span className="absolute top-2.5 right-2.5 text-[10px] px-2 py-0.5 rounded-full bg-[#FCF4DF]/95 text-[#8A6719] font-semibold">
                        샘플 명작
                      </span>
                    )}
                  </div>
                  <div className="p-4 space-y-1.5">
                    <h4 className="font-serif-book font-bold text-base text-[#2F2822] line-clamp-1">
                      {book.title}
                    </h4>
                    <p className="text-xs text-[#6B5E52] line-clamp-2">
                      {book.subtitle || book.theme}
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="flex-1 py-2 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    그림책 읽기
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditBook(book.id)}
                    className="px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-medium text-[#2F2822] cursor-pointer"
                  >
                    다듬기
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
