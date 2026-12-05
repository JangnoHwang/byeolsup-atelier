import { useMemo, useState } from 'react';
import { Loader2, Scissors, Sparkles } from 'lucide-react';
import type { AgeGroup, AuthorSettings, StoryPage } from '../../types';
import {
  chunksFromStarts,
  SENTENCES_PER_PAGE,
  sentenceUnits,
  splitText,
  type SplitMethod,
} from '../../services/pageSplitter';
import { RECOMMENDED_SCENES } from '../../services/journey';
import { suggestSceneSplit, type SceneSplitResult } from '../../services/journeyAi';
import { ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

interface SplitPagesModalProps {
  pages: StoryPage[];
  /** 처음에 고를 쪽 (보통 글이 가장 긴 쪽) */
  initialIndex: number;
  ageGroup: AgeGroup;
  settings: AuthorSettings;
  /** scenes: AI가 고른 쪽마다 그림 장면 한 줄 (있을 때만) */
  onApply: (index: number, chunks: string[], scenes?: string[]) => void;
  onClose: () => void;
}

/** 긴 글을 여러 쪽으로 나누기 — 미리 보고 정한다. 글은 한 글자도 바뀌지 않는다 */
export function SplitPagesModal({ pages, initialIndex, ageGroup, settings, onApply, onClose }: SplitPagesModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [method, setMethod] = useState<SplitMethod>('ai');
  const [perPage, setPerPage] = useState(SENTENCES_PER_PAGE[ageGroup]);
  const [ai, setAi] = useState<{ key: string; result: SceneSplitResult } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const page = pages[index];
  const units = useMemo(() => (page ? sentenceUnits(page.text) : []), [page]);
  const aiKey = `${page?.id ?? ''}:${page?.text ?? ''}`;
  const aiResult = ai && ai.key === aiKey ? ai.result : null;

  const chunks = useMemo(() => {
    if (!page) return [];
    if (method === 'ai') return aiResult ? chunksFromStarts(units, aiResult.starts) : [];
    return splitText(page.text, method, perPage);
  }, [page, method, perPage, aiResult, units]);
  const notes = method === 'ai' && aiResult ? aiResult.notes : [];
  const totalAfter = pages.length - 1 + chunks.length;

  const askAi = async () => {
    setAiBusy(true);
    setAiError(null);
    try {
      const result = await suggestSceneSplit({
        sentences: units.map((u) => u.text),
        ageGroup,
        otherPages: pages.length - 1,
        settings,
      });
      setAi({ key: aiKey, result });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI가 나눌 곳을 고르지 못했어요.');
    } finally {
      setAiBusy(false);
    }
  };

  const methodBtn = (id: SplitMethod, label: string, hint: string) => (
    <button
      type="button"
      onClick={() => setMethod(id)}
      aria-pressed={method === id}
      className={`text-left rounded-xl p-3 min-h-11 cursor-pointer ${
        method === id ? 'bg-[#F9EAE4] ring-2 ring-[#D97757]' : 'bg-[#FAF6EE] hover:bg-[#F3ECE0]'
      }`}
    >
      <span className="block text-sm font-bold text-[#2F2822]">{label}</span>
      <span className="block text-xs text-[#6B5E52] mt-0.5">{hint}</span>
    </button>
  );

  return (
    <ModalShell
      title="쪽 나누기"
      subtitle="긴 글을 그림책 장면으로 나눠요. 글은 한 글자도 바뀌지 않고, 나누기 전 원고는 판본으로 남겨요."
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
            onClick={() =>
              onApply(
                index,
                chunks,
                notes.length === chunks.length ? notes.map((n) => n.scene) : undefined
              )
            }
          >
            {chunks.length < 2
              ? method === 'ai' && !aiResult
                ? 'AI에게 먼저 물어봐 주세요'
                : '나눌 곳이 없어요'
              : `${chunks.length}쪽으로 나누기`}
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {methodBtn('ai', 'AI가 장면 찾기 (추천)', '장소·시간·인물이 바뀌는 곳, 넘기고 싶은 곳에서 나눠요')}
            {methodBtn('blankLine', '빈 줄마다', '내가 빈 줄을 넣어 둔 곳에서 나눠요')}
            {methodBtn('sentences', '문장 수로', `한 쪽에 ${perPage}문장씩 (문단 끝은 지켜요)`)}
          </div>

          {method === 'ai' && (
            <div className="space-y-2">
              <button type="button" className={aiResult ? secondaryBtn : primaryBtn} disabled={aiBusy} onClick={() => void askAi()}>
                {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {aiBusy ? 'AI가 장면을 찾는 중…' : aiResult ? '다시 물어보기' : 'AI에게 나눌 곳 묻기'}
              </button>
              <p className="text-xs text-[#6B5E52]">
                AI는 문장을 고치지 않고 '어디서 끊을지'만 골라요.
                {settings.provider === 'demo' ? ' 지금은 체험판이라 장면이 바뀌는 말(그때·다음 날·갑자기…)과 길이로 어림해요.' : ''}
              </p>
              {aiError && (
                <p className="rounded-xl bg-[#F9EAE4] px-3 py-2 text-sm text-[#B35638]" role="alert">
                  {aiError}
                </p>
              )}
            </div>
          )}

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
          {method === 'blankLine' && (
            <p className="text-xs text-[#6B5E52]">
              원고지에서 장면이 바뀌는 곳마다 빈 줄(엔터 두 번)을 넣어 두면, 정확히 그곳에서 나눠요.
            </p>
          )}
        </div>

        {chunks.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#2F2822]">미리 보기</span>
              <span className="text-xs text-[#6B5E52]">
                나누면 책 전체 {totalAfter}쪽 (그림책은 보통 {RECOMMENDED_SCENES.min}~{RECOMMENDED_SCENES.max}장면)
              </span>
            </div>
            <ol className="space-y-2">
              {chunks.map((c, i) => (
                <li key={i} className="rounded-xl bg-[#FAF6EE] p-3 space-y-1">
                  <div className="text-xs font-bold text-[#B35638]">
                    {(page?.pageNumber ?? 1) + i}쪽 · {c.replace(/\s/g, '').length}자
                  </div>
                  <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line">{c}</p>
                  {notes[i] && (notes[i].scene || notes[i].why) && (
                    <p className="text-xs text-[#6B5E52]">
                      {notes[i].scene && <>그림: {notes[i].scene}</>}
                      {notes[i].scene && notes[i].why && ' · '}
                      {notes[i].why}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
