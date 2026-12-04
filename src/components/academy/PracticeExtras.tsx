import { useState } from 'react';
import { BookmarkPlus, CheckCircle2, History, RotateCcw } from 'lucide-react';
import { MAX_REVISIONS } from '../../services/extraStorage';
import type { Lesson, LessonNote } from '../../types';

interface PracticeExtrasProps {
  lesson: Lesson;
  practiceText: string;
  note: LessonNote | undefined;
  inGraduation: boolean;
  onUpdateNote: (updater: (prev: LessonNote) => LessonNote) => void;
  onAddToGraduation: () => void;
  onRestoreText: (text: string) => void;
  onNotify: (message: string) => void;
}

function chars(text: string): number {
  return text.replace(/\s/g, '').length;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 실습 칸 아래: 자기 점검표 3개, 다시 쓰기 기록(최대 3번), 졸업 작품 노트에 담기 */
export function PracticeExtras({
  lesson,
  practiceText,
  note,
  inGraduation,
  onUpdateNote,
  onAddToGraduation,
  onRestoreText,
  onNotify,
}: PracticeExtrasProps) {
  const checks = lesson.selfChecks ?? [];
  const revisions = note?.revisions ?? [];
  const [compareIdx, setCompareIdx] = useState<number | null>(null);
  const compare = compareIdx !== null ? revisions[compareIdx] : null;
  const checkedCount = checks.filter((_, i) => note?.checks[i]).length;

  const toggleCheck = (idx: number, value: boolean) => {
    onUpdateNote((prev) => {
      const next = checks.map((_, i) => (i === idx ? value : Boolean(prev.checks[i])));
      return { ...prev, checks: next };
    });
  };

  const handleKeepAndRewrite = () => {
    const text = practiceText.trim();
    if (!text) {
      onNotify('먼저 실습 칸에 글을 써 주세요.');
      return;
    }
    if (revisions.length > 0 && revisions[revisions.length - 1].text.trim() === text) {
      onNotify('지금 글은 이미 보관되어 있어요. 고쳐 쓴 뒤 다시 눌러 주세요.');
      return;
    }
    const full = revisions.length >= MAX_REVISIONS;
    onUpdateNote((prev) => ({
      ...prev,
      revisions: [...prev.revisions, { text, savedAt: new Date().toISOString() }].slice(-MAX_REVISIONS),
    }));
    setCompareIdx(Math.min(revisions.length, MAX_REVISIONS - 1));
    onNotify(
      full
        ? `보관했어요. 기록은 ${MAX_REVISIONS}개까지라 가장 오래된 글은 빠졌어요. 이제 실습 칸에서 고쳐 써 보세요.`
        : `${Math.min(revisions.length + 1, MAX_REVISIONS)}번째 글로 보관했어요. 이제 실습 칸에서 고쳐 써 보세요.`
    );
  };

  return (
    <div className="space-y-4">
      {/* 자기 점검표 */}
      {checks.length > 0 && (
        <div className="rounded-2xl border border-[#C9DEC9] bg-[#EAF1EB]/40 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#3C5B42] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              스스로 점검하기
            </span>
            <span className="text-[11px] text-[#44634A]">
              {checkedCount}/{checks.length}
            </span>
          </div>
          <ul className="space-y-1.5">
            {checks.map((q, i) => (
              <li key={i}>
                <label className="flex items-start gap-2.5 min-h-9 text-xs sm:text-sm text-[#2F2822] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(note?.checks[i])}
                    onChange={(e) => toggleCheck(i, e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#6E8B74] shrink-0"
                  />
                  <span className="leading-relaxed">{q}</span>
                </label>
              </li>
            ))}
          </ul>
          {checkedCount < checks.length && checkedCount > 0 && (
            <p className="text-[11px] text-[#44634A]">
              체크하지 못한 질문이 있다면, 지금 글을 보관하고 다시 써 보세요.
            </p>
          )}
        </div>
      )}

      {/* 다시 쓰기 기록 & 졸업 작품 노트 */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleKeepAndRewrite}
          className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE] text-[#2F2822] text-xs font-semibold cursor-pointer"
        >
          <History className="w-4 h-4" />
          지금 글 보관하고 다시 쓰기 ({revisions.length}/{MAX_REVISIONS})
        </button>
        <button
          type="button"
          onClick={onAddToGraduation}
          className={`inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            inGraduation
              ? 'border border-[#EED9A1] bg-[#FCF4DF] text-[#8A6719]'
              : 'border border-[#E5B85B] bg-[#FFFDF9] hover:bg-[#FCF4DF] text-[#8A6719]'
          }`}
          title="이 강의 실습 글을 졸업 작품 노트에 모아요"
        >
          <BookmarkPlus className="w-4 h-4" />
          {inGraduation ? '졸업 작품 노트에 담김 (다시 담기)' : '졸업 작품 노트에 담기'}
        </button>
      </div>

      {revisions.length > 0 && (
        <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE]/60 p-4 space-y-3">
          <div className="text-xs font-bold text-[#2F2822]">다시 쓰기 기록 — 눌러서 지금 글과 비교</div>
          <div className="flex flex-wrap gap-2">
            {revisions.map((r, i) => (
              <button
                key={`${r.savedAt}-${i}`}
                type="button"
                onClick={() => setCompareIdx(compareIdx === i ? null : i)}
                className={`min-h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer border ${
                  compareIdx === i
                    ? 'bg-[#2F2822] border-[#2F2822] text-white'
                    : 'bg-[#FFFDF9] border-[#E8DFD1] text-[#2F2822]'
                }`}
              >
                {i + 1}번째 글 · {shortDate(r.savedAt)} · {chars(r.text)}자
              </button>
            ))}
          </div>
          {compare && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#FFFDF9] border border-[#E8DFD1] p-3 space-y-2">
                <div className="text-[11px] font-bold text-[#8B7B6B]">
                  {compareIdx! + 1}번째 글 ({chars(compare.text)}자)
                </div>
                <p className="font-serif-book text-sm text-[#6B5E52] leading-relaxed whitespace-pre-line">
                  {compare.text}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('실습 칸을 이 글로 되돌릴까요? 지금 글은 사라져요 (먼저 보관하려면 취소).')) {
                      onRestoreText(compare.text);
                    }
                  }}
                  className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-lg text-[11px] font-semibold text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  이 글로 되돌리기
                </button>
              </div>
              <div className="rounded-xl bg-[#FFFDF9] border border-[#6E8B74]/60 p-3 space-y-2">
                <div className="text-[11px] font-bold text-[#44634A]">지금 글 ({chars(practiceText)}자)</div>
                <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line">
                  {practiceText.trim() || '(아직 비어 있어요)'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
