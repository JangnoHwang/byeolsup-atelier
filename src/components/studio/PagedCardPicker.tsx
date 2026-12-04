import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { CardSearchBar, Pager, usePaged } from '../common/CardSearchPager';

export interface PickerItem {
  id: string;
  name: string;
  /** 한 줄에 보일 짧은 설명 */
  sub: string;
  /** 길게 누르거나 마우스를 올렸을 때 보이는 전체 설명 */
  detail?: string;
}

interface PagedCardPickerProps<T> {
  title: string;
  items: T[];
  toItem: (item: T) => PickerItem;
  search: (items: T[], query: string) => T[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  quickTags: string[];
  placeholder: string;
  accent: string;
  unit: string;
}

/** 스튜디오에서 캐릭터·세계관을 찾아 고르기 — 검색 + 5개씩 넘기기, 고른 것은 위에 따로 보임 */
export function PagedCardPicker<T>({
  title,
  items,
  toItem,
  search,
  selectedIds,
  onToggle,
  quickTags,
  placeholder,
  accent,
  unit,
}: PagedCardPickerProps<T>) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => search(items, query), [items, query, search]);
  const paged = usePaged(shown, query);
  const byId = useMemo(() => new Map(items.map((it) => [toItem(it).id, toItem(it)])), [items, toItem]);
  const selected = selectedIds.map((id) => byId.get(id)).filter((x): x is PickerItem => Boolean(x));

  return (
    <div className="space-y-2">
      <span className="text-xs font-bold text-[#2F2822]">{title}</span>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="고른 카드">
          {selected.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => onToggle(it.id)}
              className="inline-flex items-center gap-1 min-h-8 px-2.5 rounded-full text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: accent }}
              title="눌러서 빼기"
            >
              {it.name} ✕
            </button>
          ))}
        </div>
      )}
      <CardSearchBar
        value={query}
        onChange={setQuery}
        placeholder={placeholder}
        quickTags={quickTags}
        accent={accent}
        compact
      />
      <ul className="space-y-1">
        {paged.pageItems.map((raw) => {
          const it = toItem(raw);
          const on = selectedIds.includes(it.id);
          return (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => onToggle(it.id)}
                aria-pressed={on}
                title={it.detail || it.sub}
                className="w-full text-left flex items-center gap-2 rounded-xl border px-2.5 min-h-10 cursor-pointer bg-[#FFFDF9]"
                style={{ borderColor: on ? accent : '#E8DFD1' }}
              >
                <span
                  className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                  style={on ? { backgroundColor: accent, borderColor: accent } : { borderColor: '#D9CCBB' }}
                >
                  {on && <Check className="w-3.5 h-3.5 text-white" />}
                </span>
                <span className="min-w-0 flex-1 flex items-baseline gap-1.5">
                  <span className="text-xs font-bold text-[#2F2822] shrink-0 max-w-full truncate">{it.name}</span>
                  <span className="text-[11px] text-[#8B7B6B] truncate min-w-0">{it.sub}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {paged.total === 0 && <p className="text-[11px] text-[#8B7B6B]">찾는 카드가 없어요.</p>}
      <Pager page={paged.page} pageCount={paged.pageCount} total={paged.total} onPage={paged.setPage} unit={unit} />
    </div>
  );
}
