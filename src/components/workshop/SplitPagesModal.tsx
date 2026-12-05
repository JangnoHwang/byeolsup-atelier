import { useMemo, useState } from 'react';
import { Scissors } from 'lucide-react';
import type { AgeGroup, StoryPage } from '../../types';
import { SENTENCES_PER_PAGE, splitText, type SplitMethod } from '../../services/pageSplitter';
import { RECOMMENDED_SCENES } from '../../services/journey';
import { ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

interface SplitPagesModalProps {
  pages: StoryPage[];
  /** 처음에 고를 쪽 (보통 글이 가장 긴 쪽) */
  initialIndex: number;
  ageGroup: AgeGroup;
  onApply: (index: number, chunks: string[]) => void;
  onClose: () => void;
}

/** 긴 글을 여러 쪽으로 나누기 — 미리 보고 정한다. 글은 한 글자도 바뀌지 않는다 */
export function SplitPagesModal({ pages, initialIndex, ageGroup, onApply, onClose }: SplitPagesModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [method, setMethod] = useState<SplitMethod>('blankLine');
  const [perPage, setPerPage] = useState(SENTENCES_PER_PAGE[ageGroup]);
  const page = pages[index];
  const chunks = useMemo(
    () => (page ? splitText(page.text, method, perPage) : []),
    [page, method, perPage]
  );
  const totalAfter = pages.length - 1 + chunks.length;

  const methodBtn = (id: SplitMethod, label: string, hint: string) => (
    <button
      type="button"
      onClick={() => setMethod(id)}
      className={`text-left rounded-2xl border p-3 min-h-11 cursor-pointer ${
        method === id ? 'border-[#D97757] bg-[#F9EAE4]' : 'border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE]'
      }`}
    >
      <span className="block text-sm font-bold text-[#2F2822]">{label}</span>
      <span className="block text-xs text-[#6B5E52] mt-0.5">{hint}</span>
    </button>
  );

  return (
    <ModalShell
      title="쪽 나누기"
      subtitle="긴 글을 그림책 장면으로 나눠요. 글은 바뀌지 않고, 나누기 전 원고는 판본으로 남겨요."
      icon={<Scissors className="w-5 h-5 text-[#D97757]" />}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={secondaryBtn} onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className={primaryBtn}
            disabled={chunks.length < 2}
            onClick={() => onApply(index, chunks)}
          >
            {chunks.length < 2 ? '나눌 곳이 없어요' : `${chunks.length}쪽으로 나누기`}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {pages.length > 1 && (
          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-[#2F2822]">나눌 쪽</span>
            <select
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
              className="w-full min-h-11 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 text-sm text-[#2F2822]"
            >
              {pages.map((p, i) => (
                <option key={p.id} value={i}>
                  {p.pageNumber}쪽 · {p.text.replace(/\s/g, '').length}자 · {p.text.trim().slice(0, 20) || '빈 쪽'}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="space-y-2">
          <span className="text-sm font-bold text-[#2F2822]">나누는 방법</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {methodBtn('blankLine', '빈 줄마다', '글 사이에 빈 줄을 넣어 둔 곳에서 나눠요')}
            {methodBtn('sentences', '문장 수로', `한 쪽에 ${perPage}문장씩 (문단 끝은 지켜요)`)}
          </div>
          {method === 'sentences' && (
            <label className="flex items-center gap-3 text-sm text-[#2F2822]">
              <span className="shrink-0">한 쪽에</span>
              <input
                type="range"
                min={1}
                max={8}
                value={perPage}
                onChange={(e) => setPerPage(Number(e.target.value))}
                className="flex-1"
              />
              <span className="shrink-0 font-bold w-14 text-right">{perPage}문장</span>
            </label>
          )}
          <p className="text-xs text-[#6B5E52]">
            팁: 원하는 곳에서 정확히 나누려면, 원고지에서 장면이 바뀌는 곳마다 빈 줄(엔터 두 번)을 넣고 「빈 줄마다」를 고르세요.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#2F2822]">미리 보기</span>
            <span className="text-xs text-[#6B5E52]">
              나누면 책 전체 {totalAfter}쪽 (그림책은 보통 {RECOMMENDED_SCENES.min}~{RECOMMENDED_SCENES.max}장면)
            </span>
          </div>
          <ol className="space-y-2">
            {chunks.map((c, i) => (
              <li key={i} className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-3">
                <div className="text-xs font-bold text-[#D97757] mb-1">
                  {(page?.pageNumber ?? 1) + i}쪽 · {c.replace(/\s/g, '').length}자
                </div>
                <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line">{c}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </ModalShell>
  );
}
