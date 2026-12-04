import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { CARDS_PER_PAGE } from '../../data/cardCatalog';

/** 목록을 5개씩 나누고, 검색어·목록이 바뀌면 첫 쪽으로 돌아간다 */
export function usePaged<T>(items: T[], resetKey: string, perPage = CARDS_PER_PAGE) {
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  useEffect(() => {
    setPage(0);
  }, [resetKey]);
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = useMemo(
    () => items.slice(safePage * perPage, safePage * perPage + perPage),
    [items, safePage, perPage]
  );
  return { page: safePage, pageCount, pageItems, setPage, total: items.length };
}

interface CardSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  quickTags?: string[];
  accent?: string;
  /** 빠른 낱말을 한 줄로 두고 옆으로 밀어 보기 (좁은 칸용) */
  compact?: boolean;
}

export function CardSearchBar({
  value,
  onChange,
  placeholder,
  quickTags = [],
  accent = '#D97757',
  compact = false,
}: CardSearchBarProps) {
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-4 h-4 text-[#8B7B6B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] pl-9 pr-10 text-sm text-[#2F2822] focus:outline-none focus:border-[#D97757]"
          aria-label={placeholder}
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-[#8B7B6B] hover:bg-[#FAF6EE] cursor-pointer"
            aria-label="검색어 지우기"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {quickTags.length > 0 && (
        <div className={compact ? 'flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1' : 'flex flex-wrap gap-1.5'}>
          {quickTags.map((t) => {
            const active = value.trim() === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onChange(active ? '' : t)}
                className="min-h-8 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer shrink-0 whitespace-nowrap"
                style={
                  active
                    ? { backgroundColor: accent, borderColor: accent, color: '#FFFFFF' }
                    : { backgroundColor: '#FAF6EE', borderColor: '#E8DFD1', color: '#6B5E52' }
                }
              >
                {t}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface PagerProps {
  page: number;
  pageCount: number;
  total: number;
  onPage: (page: number) => void;
  unit?: string;
}

export function Pager({ page, pageCount, total, onPage, unit = '개' }: PagerProps) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <span className="text-[11px] text-[#8B7B6B]">
        {total}
        {unit} 중 {page * CARDS_PER_PAGE + 1}~{Math.min(total, page * CARDS_PER_PAGE + CARDS_PER_PAGE)}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(Math.max(0, page - 1))}
          disabled={page === 0}
          className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-[#2F2822] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="이전 쪽"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="min-w-14 text-center text-xs font-bold text-[#2F2822]">
          {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          onClick={() => onPage(Math.min(pageCount - 1, page + 1))}
          disabled={page >= pageCount - 1}
          className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-[#2F2822] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="다음 쪽"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
