import { useState } from 'react';
import { History, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { BookVersion, StoryBook } from '../../types';
import { fieldClass, ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

export const MAX_VERSIONS = 20;

interface VersionsModalProps {
  book: StoryBook;
  /** 판본 목록이 바뀐 책 / 되돌린 책을 넘긴다 */
  onUpdateBook: (next: StoryBook) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}

function bookText(pages: { pageNumber: number; text: string }[]): string {
  return pages
    .filter((p) => p.text.trim())
    .map((p) => p.text.trim())
    .join('\n\n');
}

function charCount(text: string): number {
  return text.replace(/\s/g, '').length;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

/** 지금 원고를 판본으로 만든다 (글만 — 그림은 넣지 않는다) */
export function makeVersion(book: StoryBook, label: string): BookVersion {
  return {
    id: `ver-${Date.now()}`,
    savedAt: new Date().toISOString(),
    label: label.trim() || `${(book.versions?.length ?? 0) + 1}번째 판본`,
    title: book.title,
    pages: book.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
  };
}

export function VersionsModal({ book, onUpdateBook, onClose, onNotify }: VersionsModalProps) {
  const versions = book.versions ?? [];
  const [label, setLabel] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(versions[0]?.id ?? null);
  const selected = versions.find((v) => v.id === selectedId) ?? null;

  const currentText = bookText(book.pages);

  const handleSave = () => {
    const ver = makeVersion(book, label);
    const next = [ver, ...versions].slice(0, MAX_VERSIONS);
    onUpdateBook({ ...book, versions: next });
    setSelectedId(ver.id);
    setLabel('');
    onNotify(`「${ver.label}」 판본을 저장했어요.`);
  };

  const handleRestore = (ver: BookVersion) => {
    if (!window.confirm(`「${ver.label}」 판본으로 글을 되돌릴까요?\n지금 글은 먼저 판본으로 저장해 둡니다.`)) return;
    const backup = makeVersion(book, '되돌리기 전 자동 저장');
    // 쪽 수가 같으면 글만 바꾸고(그림 유지), 판본이 더 길면 빈 쪽을 붙인다
    const pages = ver.pages.map((vp, i) => {
      const existing = book.pages[i];
      if (existing) return { ...existing, text: vp.text, pageNumber: i + 1 };
      return {
        id: `page-${Date.now()}-${i + 1}`,
        pageNumber: i + 1,
        text: vp.text,
        sceneDescription: '',
        imagePrompt: '',
        narrationNote: '',
      };
    });
    onUpdateBook({
      ...book,
      pages: pages.length > 0 ? pages : book.pages,
      versions: [backup, ...versions].slice(0, MAX_VERSIONS),
    });
    onNotify(`「${ver.label}」 판본으로 되돌렸어요. 되돌리기 전 글은 판본으로 남겨 두었어요.`);
  };

  const handleDelete = (ver: BookVersion) => {
    if (!window.confirm(`「${ver.label}」 판본을 지울까요?`)) return;
    const next = versions.filter((v) => v.id !== ver.id);
    onUpdateBook({ ...book, versions: next.length > 0 ? next : undefined });
    if (selectedId === ver.id) setSelectedId(next[0]?.id ?? null);
  };

  return (
    <ModalShell
      title="판본 저장 · 비교"
      subtitle={`《${book.title}》 · 글만 저장해요 (최대 ${MAX_VERSIONS}개)`}
      icon={<History className="w-5 h-5 text-[#6E8B74]" />}
      onClose={onClose}
      widthClass="max-w-5xl"
    >
      <div className="flex flex-wrap items-end gap-2 mb-5">
        <label className="flex-1 min-w-[200px] space-y-1">
          <span className="text-xs font-bold text-[#2F2822]">판본 이름 (비워도 돼요)</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="예) 합평 전 초고, 첫 장면 바꾼 판"
            className={fieldClass}
          />
        </label>
        <button type="button" onClick={handleSave} className={primaryBtn}>
          <Save className="w-4 h-4" />
          지금 글을 판본으로 저장
        </button>
      </div>

      {versions.length === 0 ? (
        <p className="text-sm text-[#6B5E52] rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-5 text-center">
          아직 저장한 판본이 없어요. 크게 고치기 전에 한 번 저장해 두면, 나중에 비교하거나 되돌릴 수 있어요.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <ul className="lg:col-span-4 space-y-2">
            {versions.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(v.id)}
                  className={`w-full text-left rounded-2xl border p-3 cursor-pointer ${
                    v.id === selectedId ? 'border-[#6E8B74] bg-[#EAF1EB]/60' : 'border-[#E8DFD1] bg-[#FFFDF9]'
                  }`}
                >
                  <div className="text-sm font-bold text-[#2F2822]">{v.label}</div>
                  <div className="text-[11px] text-[#6B5E52] mt-0.5">
                    {formatDate(v.savedAt)} · {charCount(bookText(v.pages)).toLocaleString()}자
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {selected && (
            <div className="lg:col-span-8 space-y-3">
              <div className="flex flex-wrap gap-2 justify-end">
                <button type="button" onClick={() => handleDelete(selected)} className={secondaryBtn}>
                  <Trash2 className="w-4 h-4" />
                  판본 지우기
                </button>
                <button type="button" onClick={() => handleRestore(selected)} className={secondaryBtn}>
                  <RotateCcw className="w-4 h-4" />
                  이 판본으로 되돌리기
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE] p-4">
                  <div className="text-[11px] font-bold text-[#8B7B6B] mb-2">
                    판본: {selected.label} ({charCount(bookText(selected.pages)).toLocaleString()}자)
                  </div>
                  <p className="font-serif-book text-sm text-[#6B5E52] leading-relaxed whitespace-pre-line max-h-[50dvh] overflow-y-auto">
                    {bookText(selected.pages) || '(빈 원고)'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#6E8B74]/50 bg-[#FFFDF9] p-4">
                  <div className="text-[11px] font-bold text-[#44634A] mb-2">
                    지금 글 ({charCount(currentText).toLocaleString()}자)
                  </div>
                  <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line max-h-[50dvh] overflow-y-auto">
                    {currentText || '(빈 원고)'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
