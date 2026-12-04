import { useMemo, useState } from 'react';
import {
  BookOpen,
  Copy,
  Feather,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../data/artStyles';
import type { AgeGroup, StoryBook, StudioSeedDraft } from '../../types';

interface LibraryViewProps {
  books: StoryBook[];
  onOpenBook: (book: StoryBook) => void;
  onEditBook: (bookId: string) => void;
  onDuplicateBook: (book: StoryBook) => Promise<StoryBook>;
  onDeleteBook: (bookId: string) => Promise<void>;
  onStartStudioWithSeed: (seed: StudioSeedDraft) => void;
  onOpenSettings: () => void;
  onOpenTransfer: () => void;
  onNotify: (message: string) => void;
}

export function LibraryView({
  books,
  onOpenBook,
  onEditBook,
  onDuplicateBook,
  onDeleteBook,
  onStartStudioWithSeed,
  onOpenSettings,
  onOpenTransfer,
  onNotify,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [ageFilter, setAgeFilter] = useState<'all' | AgeGroup>('all');

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (ageFilter !== 'all' && b.ageGroup !== ageFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.subtitle.toLowerCase().includes(q) ||
        (b.seriesName ?? '').toLowerCase().includes(q) ||
        b.theme.toLowerCase().includes(q)
      );
    });
  }, [ageFilter, books, search]);

  return (
    <div className="space-y-6">
      {/* 상단 헤더 */}
      <div className="atelier-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-[#D97757] uppercase tracking-wider">
            내 서재 · 작품 책장
          </span>
          <h2 className="text-2xl font-bold font-serif-book text-[#2F2822] mt-1">
            내가 피워낸 소중한 동화책 ({books.length}권)
          </h2>
          <p className="text-sm text-[#6B5E52] mt-1">
            책을 열어 양면 펼침으로 감상하고, 소리 내어 읽어 보며 퇴고하고, PDF 동화책으로 소장해 보세요.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3.5 py-2.5 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
          >
            백업 / 복원
          </button>
          <button
            type="button"
            onClick={onOpenTransfer}
            className="px-3.5 py-2.5 rounded-xl border border-[#DDD5EB] bg-[#F0EDF6]/60 hover:bg-[#F0EDF6] text-xs font-semibold text-[#675785] cursor-pointer"
          >
            다른 기기에서 원고 받기
          </button>
          <button
            type="button"
            onClick={() => onStartStudioWithSeed({})}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>새 동화책 만들기</span>
          </button>
        </div>
      </div>

      {/* 검색 및 연령 필터 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#8B7B6B] absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="제목, 시리즈명, 주제로 동화 찾기..."
            className="w-full rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] pl-10 pr-3 py-2 text-sm text-[#2F2822]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: '전체' },
              { id: 'toddler', label: '영유아 (3~5세)' },
              { id: 'kindergarten', label: '유치원 (5~7세)' },
              { id: 'elementary', label: '초등 (7~10세)' },
            ] as { id: 'all' | AgeGroup; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAgeFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                ageFilter === f.id
                  ? 'bg-[#2F2822] text-white'
                  : 'bg-[#FFFDF9] border border-[#E8DFD1] text-[#6B5E52]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 책장 그리드 */}
      {filteredBooks.length === 0 ? (
        <div className="atelier-card rounded-3xl p-12 text-center space-y-3">
          <p className="font-serif-book text-lg text-[#2F2822]">
            조건에 맞는 동화책이 아직 없어요.
          </p>
          <button
            type="button"
            onClick={() => onStartStudioWithSeed({})}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D97757] text-white text-xs font-semibold cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>첫 이야기 피우러 가기</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredBooks.map((book) => {
            const ageMeta = AGE_GROUP_META[book.ageGroup] ?? AGE_GROUP_META.kindergarten;
            const styleMeta = ART_STYLE_PRESETS.find((s) => s.id === book.artStyle);
            return (
              <article
                key={book.id}
                className="atelier-card rounded-3xl overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  <div
                    onClick={() => onOpenBook(book)}
                    className="aspect-[4/3] bg-[#F3ECE0] relative overflow-hidden cursor-pointer"
                  >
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
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FFFDF9]/95 border border-[#E8DFD1] text-[#2F2822] font-medium">
                        {ageMeta.label}
                      </span>
                      {book.seriesName && (
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FCF4DF]/95 text-[#8A6719] font-semibold">
                          {book.seriesName} #{book.seriesOrder ?? 1}
                        </span>
                      )}
                    </div>
                    {book.isSample && (
                      <span className="absolute top-3 right-3 text-[10px] px-2 py-0.5 rounded-full bg-[#2F2822]/80 text-white font-semibold">
                        샘플 명작
                      </span>
                    )}
                  </div>

                  <div className="p-5 space-y-2">
                    <h3 className="font-serif-book font-bold text-xl text-[#2F2822] leading-snug">
                      {book.title}
                    </h3>
                    {book.subtitle && (
                      <p className="text-xs text-[#6B5E52] line-clamp-2">
                        {book.subtitle}
                      </p>
                    )}
                    <div className="text-[11px] text-[#8B7B6B] pt-1 flex items-center justify-between">
                      <span>
                        {styleMeta?.nameKo} · {book.pages.length}장면
                      </span>
                      <span>글·그림 {book.authorName}</span>
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 border-t border-[#EFE7DA] space-y-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenBook(book)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>펼쳐 보기 · 낭독</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditBook(book.id)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
                    >
                      <Feather className="w-3.5 h-3.5" />
                      <span>편집</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        onStartStudioWithSeed({ previousBookId: book.id })
                      }
                      className="inline-flex items-center gap-1 text-[#44634A] hover:underline font-medium cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>시리즈 다음 편 쓰기</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const copy = await onDuplicateBook(book);
                          onNotify(`‘${copy.title}’ 사본을 만들었어요!`);
                        }}
                        className="inline-flex items-center gap-1 text-[#6B5E52] hover:text-[#2F2822] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>복제</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            window.confirm(`《${book.title}》 책을 지울까요? 지운 책은 되살릴 수 없어요.`)
                          ) {
                            await onDeleteBook(book.id);
                            onNotify('책을 지웠어요.');
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[#B35638] hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>삭제</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
