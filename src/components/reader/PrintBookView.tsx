import { AGE_GROUP_META, ART_STYLE_PRESETS } from '../../data/artStyles';
import type { StoryBook } from '../../types';

export type PrintLayoutMode = 'spread' | 'single';

interface PrintBookViewProps {
  book: StoryBook | null;
  layoutMode: PrintLayoutMode;
}

export function PrintBookView({ book, layoutMode }: PrintBookViewProps) {
  if (!book) return null;

  const ageLabel = (AGE_GROUP_META[book.ageGroup] ?? AGE_GROUP_META.kindergarten).label;
  const styleLabel =
    ART_STYLE_PRESETS.find((s) => s.id === book.artStyle)?.nameKo ?? book.artStyle;

  return (
    <div className="print-book-root" aria-hidden="true">
      {/* 표지 페이지 */}
      <section className="print-sheet">
        <div className="flex flex-col items-center justify-center flex-1 text-center gap-6 py-8">
          <div className="text-xs tracking-[0.2em] text-[#6B5E52] uppercase">
            {book.seriesName ? `${book.seriesName} · 제${book.seriesOrder ?? 1}권` : '별숲 아틀리에 창작 동화'}
          </div>
          {book.coverImageUrl && (
            <div className="w-[72%] max-w-[520px] aspect-[4/3] rounded-2xl overflow-hidden border-2 border-[#E8DFD1]">
              <img
                src={book.coverImageUrl}
                alt={book.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="space-y-2 max-w-xl">
            <h1 className="text-4xl font-bold font-serif-book text-[#2F2822]">
              {book.title}
            </h1>
            {book.subtitle && (
              <p className="text-lg font-serif-book text-[#6B5E52]">{book.subtitle}</p>
            )}
          </div>
          <div className="pt-4 text-base text-[#2F2822] font-medium">
            글·그림 {book.authorName}
          </div>
        </div>
        <div className="text-center text-xs text-[#8B7B6B] border-t border-[#E8DFD1] pt-3">
          {ageLabel} · {styleLabel}
        </div>
      </section>

      {/* 본문 페이지 */}
      {book.pages.map((page) => (
        <section key={page.id} className="print-sheet">
          {layoutMode === 'spread' ? (
            <div className="print-spread flex-1">
              <div className="rounded-xl overflow-hidden border border-[#E8DFD1] bg-[#FAF6EE] aspect-[4/3] flex items-center justify-center">
                {page.imageUrl ? (
                  <img
                    src={page.imageUrl}
                    alt={`${page.pageNumber}쪽 삽화`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-6 text-center text-sm text-[#8B7B6B]">
                    {page.sceneDescription}
                  </div>
                )}
              </div>
              <div className="px-4 flex flex-col justify-center">
                <p className="font-serif-book text-xl leading-[2.1] text-[#2F2822] whitespace-pre-line">
                  {page.text}
                </p>
              </div>
            </div>
          ) : (
            <div className="print-single flex-1">
              <div className="w-[82%] max-w-[560px] rounded-xl overflow-hidden border border-[#E8DFD1] bg-[#FAF6EE] aspect-[4/3] flex items-center justify-center">
                {page.imageUrl ? (
                  <img
                    src={page.imageUrl}
                    alt={`${page.pageNumber}쪽 삽화`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-6 text-center text-sm text-[#8B7B6B]">
                    {page.sceneDescription}
                  </div>
                )}
              </div>
              <div className="w-[84%] max-w-[580px] text-center pt-4">
                <p className="font-serif-book text-xl leading-[2.05] text-[#2F2822] whitespace-pre-line">
                  {page.text}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-[#8B7B6B] border-t border-[#EFE7DA] pt-3">
            <span>{book.title}</span>
            <span>- {page.pageNumber} -</span>
          </div>
        </section>
      ))}

      {/* 판권 / 작가의 말 */}
      <section className="print-sheet">
        <div className="flex-1 flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6">
          <div className="text-sm font-semibold tracking-widest text-[#D97757]">
            작가의 말 &amp; 책 정보
          </div>
          <h2 className="text-2xl font-serif-book font-bold text-[#2F2822]">
            {book.title}
          </h2>
          {book.dedication && (
            <p className="font-serif-book text-base leading-relaxed text-[#6B5E52] italic">
              “{book.dedication}”
            </p>
          )}
          <div className="w-full rounded-xl bg-[#FAF6EE] border border-[#E8DFD1] p-5 text-sm text-[#6B5E52] space-y-2 text-left">
            <div>
              <strong className="text-[#2F2822]">지은이:</strong> {book.authorName}
            </div>
            <div>
              <strong className="text-[#2F2822]">추천 연령:</strong> {ageLabel}
            </div>
            <div>
              <strong className="text-[#2F2822]">이야기 주제:</strong> {book.theme}
            </div>
            <div>
              <strong className="text-[#2F2822]">담은 마음:</strong> {book.moral}
            </div>
          </div>
        </div>
        <div className="text-center text-xs text-[#8B7B6B]">
          별숲 아틀리에에서 피어난 소중한 첫 동화책
        </div>
      </section>
    </div>
  );
}
