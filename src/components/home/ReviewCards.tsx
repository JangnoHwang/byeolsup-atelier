import { useMemo, useState } from 'react';
import { Layers, RefreshCw } from 'lucide-react';
import { CURRICULUM_LESSONS } from '../../data/curriculum';
import type { LessonProgress } from '../../types';

interface ReviewCardsProps {
  lessonProgress: Record<string, LessonProgress>;
  onGoAcademy: () => void;
}

interface Card {
  front: string;
  back: string;
  from: string;
}

/** 수료한 강의에서 복습 카드를 만든다: 섹션 제목 → 팁, 편집자 비밀 노트 */
function buildCards(completedIds: Set<string>): Card[] {
  const cards: Card[] = [];
  for (const l of CURRICULUM_LESSONS) {
    if (!completedIds.has(l.id)) continue;
    const from = `${l.order}강 · ${l.title}`;
    for (const sec of l.sections) {
      if (sec.tip) {
        cards.push({ front: `${sec.heading.replace(/^\d+\.\s*/, '')} — 실제로 써 볼 때 무엇을 하면 될까요?`, back: sec.tip, from });
      }
    }
    cards.push({ front: `${l.order}강 「${l.title}」에서 편집자가 귀띔한 비밀은?`, back: l.editorSecret, from });
    if (l.selfChecks?.[0]) {
      cards.push({ front: `${l.order}강 실습 뒤 스스로 물어볼 첫 질문은?`, back: l.selfChecks[0], from });
    }
  }
  return cards;
}

export function ReviewCards({ lessonProgress, onGoAcademy }: ReviewCardsProps) {
  const completedIds = useMemo(
    () => new Set(Object.values(lessonProgress).filter((p) => p.completed).map((p) => p.lessonId)),
    [lessonProgress]
  );
  const cards = useMemo(() => buildCards(completedIds), [completedIds]);
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * 1000));
  const [flipped, setFlipped] = useState(false);
  const card = cards.length > 0 ? cards[idx % cards.length] : null;

  return (
    <section className="atelier-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-serif-book font-bold text-lg text-[#2F2822] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#8E7FA8]" />
            복습 카드
          </h3>
          <p className="text-xs text-[#6B5E52] mt-0.5">수료한 강의에서 한 장씩 — 떠올려 본 뒤 뒤집어 보세요.</p>
        </div>
        {card && (
          <span className="text-[11px] text-[#8B7B6B] whitespace-nowrap">카드 {cards.length}장</span>
        )}
      </div>

      {!card ? (
        <div className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-5 text-sm text-[#6B5E52] leading-relaxed space-y-3">
          <p>아카데미에서 강의를 하나 수료하면 복습 카드가 생겨요.</p>
          <button
            type="button"
            onClick={onGoAcademy}
            className="min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-xs font-semibold text-[#2F2822] cursor-pointer"
          >
            아카데미로 가기
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className={`w-full min-h-[150px] text-left rounded-2xl border p-5 cursor-pointer transition-colors ${
              flipped ? 'bg-[#F0EDF6]/70 border-[#DDD5EB]' : 'bg-[#FFFDF9] border-[#E8DFD1] hover:bg-[#FAF6EE]'
            }`}
            aria-label={flipped ? '카드 앞면 보기' : '카드 뒤집기'}
          >
            <div className="text-[11px] font-bold text-[#8B7B6B] mb-2">
              {flipped ? '답' : '질문'} · {card.from}
            </div>
            <p className="font-serif-book text-base text-[#2F2822] leading-relaxed">
              {flipped ? card.back : card.front}
            </p>
            {!flipped && <p className="mt-3 text-[11px] text-[#8B7B6B]">눌러서 뒤집기</p>}
          </button>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setIdx((i) => i + 1);
              }}
              className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] text-xs font-semibold text-[#2F2822] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              다음 카드
            </button>
          </div>
        </>
      )}
    </section>
  );
}
