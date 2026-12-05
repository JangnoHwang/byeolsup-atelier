import { useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { ExpertReview, ExpertRole, LineEditItem, LineEditSet, MarketCheck } from '../../../types';
import { EXPERT_INFO, formatSavedAt } from '../../../services/journey';

const ROLE_ORDER: ExpertRole[] = ['editor', 'artDirector', 'planner'];

/* ---------- 전문가 합평 ---------- */

export function ReviewView({
  review,
  onToggleTodo,
}: {
  review: ExpertReview;
  onToggleTodo: (todoId: string) => void;
}) {
  const [role, setRole] = useState<ExpertRole>('editor');
  const opinion = review.opinions.find((o) => o.role === role) ?? review.opinions[0];
  const doneCount = review.todo.filter((t) => t.done).length;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#6B5E52]">
        {formatSavedAt(review.createdAt)} 합평 · {review.round === 'dummy' ? '더미북 합평' : '원고 합평'}
        {review.generatedBy === 'demo' ? ' · 체험판 어림 평' : ''}
      </p>

      {/* 전문가 고르기: 한 번에 한 사람씩 읽는다 */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-1.5" role="tablist">
        {ROLE_ORDER.map((r) => {
          const o = review.opinions.find((x) => x.role === r);
          const active = r === role;
          return (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRole(r)}
              className={`min-h-11 rounded-xl px-1 text-sm font-bold cursor-pointer ${
                active ? 'bg-[#FFFDF9] text-[#2F2822] shadow-sm' : 'text-[#6B5E52]'
              }`}
            >
              <span className="block leading-tight">{EXPERT_INFO[r].name.replace('그림책 ', '').replace('아동문학 ', '')}</span>
              {o && <span className="block text-xs font-semibold text-[#D97757]">{o.score} / 5</span>}
            </button>
          );
        })}
      </div>

      {opinion && (
        <article className="space-y-4">
          <header className="space-y-1">
            <p className="text-xs text-[#6B5E52]">
              {EXPERT_INFO[opinion.role].name} · {EXPERT_INFO[opinion.role].focus}
            </p>
            <p className="font-serif-book text-lg font-bold text-[#2F2822] leading-snug">{opinion.verdict}</p>
          </header>

          {opinion.overview && (
            <p className="text-sm text-[#2F2822] leading-relaxed whitespace-pre-line">{opinion.overview}</p>
          )}

          {opinion.strengths.length > 0 && (
            <section className="space-y-1.5">
              <h4 className="text-sm font-bold text-[#3C5B42]">좋은 점</h4>
              <ul className="space-y-1.5">
                {opinion.strengths.map((s, i) => (
                  <li key={i} className="text-sm text-[#2F2822] leading-relaxed pl-4 relative">
                    <span className="absolute left-0 text-[#6E8B74]">•</span>
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {opinion.points.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-sm font-bold text-[#B35638]">고칠 점 {opinion.points.length}가지</h4>
              <ol className="space-y-3">
                {opinion.points.map((pt, i) => (
                  <li key={i} className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 space-y-2">
                    <p className="text-sm font-bold text-[#2F2822]">
                      {i + 1}. {pt.problem}
                    </p>
                    {pt.quote && pt.quote !== '작품 전체' && (
                      <blockquote className="font-serif-book text-sm text-[#6B5E52] border-l-2 border-[#E8DFD1] pl-3">
                        「{pt.quote}」
                      </blockquote>
                    )}
                    {pt.why && (
                      <p className="text-sm text-[#2F2822] leading-relaxed">
                        <span className="font-bold text-[#6B5E52]">왜? </span>
                        {pt.why}
                      </p>
                    )}
                    {pt.suggestion && (
                      <p className="text-sm text-[#2F2822] leading-relaxed">
                        <span className="font-bold text-[#6B5E52]">이렇게 </span>
                        {pt.suggestion}
                      </p>
                    )}
                    {pt.example && (
                      <p className="rounded-xl bg-[#EAF1EB] px-3 py-2 font-serif-book text-sm text-[#3C5B42] leading-relaxed">
                        고쳐 쓴 예: {pt.example}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </article>
      )}

      {review.agreed && (
        <section className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-4 space-y-1">
          <h4 className="text-sm font-bold text-[#2F2822]">세 사람이 함께 짚은 것</h4>
          <p className="text-sm text-[#2F2822] leading-relaxed">{review.agreed}</p>
        </section>
      )}

      {review.todo.length > 0 && (
        <TodoList review={review} doneCount={doneCount} onToggleTodo={onToggleTodo} />
      )}
    </div>
  );
}

export function TodoList({
  review,
  doneCount,
  onToggleTodo,
}: {
  review: ExpertReview;
  doneCount?: number;
  onToggleTodo: (todoId: string) => void;
}) {
  const done = doneCount ?? review.todo.filter((t) => t.done).length;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-[#2F2822]">고칠 일 목록</h4>
        <span className="text-xs text-[#6B5E52]">
          {review.todo.length}개 중 {done}개 했어요
        </span>
      </div>
      <ul className="space-y-1.5">
        {review.todo.map((t) => (
          <li key={t.id}>
            <label className="flex items-start gap-3 min-h-11 rounded-xl px-2 py-2 hover:bg-[#FAF6EE] cursor-pointer">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => onToggleTodo(t.id)}
                className="mt-0.5 w-5 h-5 accent-[#D97757] shrink-0"
              />
              <span className={`text-sm leading-relaxed ${t.done ? 'text-[#8B7B6B] line-through' : 'text-[#2F2822]'}`}>
                {t.text}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- 빨간펜 첨삭 ---------- */

const PAGE_SIZE = 8;

export function LineEditView({
  set,
  onApply,
  onSkip,
  onReopen,
  onGoToPage,
}: {
  set: LineEditSet;
  onApply: (item: LineEditItem) => void;
  onSkip: (item: LineEditItem) => void;
  onReopen: (item: LineEditItem) => void;
  onGoToPage: (pageId: string) => void;
}) {
  const [filter, setFilter] = useState<string>('남은 것');
  const [shown, setShown] = useState(PAGE_SIZE);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of set.items) if (it.status === 'open') counts.set(it.category, (counts.get(it.category) ?? 0) + 1);
    return [...counts.entries()];
  }, [set.items]);

  const handled = set.items.filter((it) => it.status !== 'open').length;
  const list = set.items.filter((it) =>
    filter === '모두' ? true : filter === '남은 것' ? it.status === 'open' : it.status === 'open' && it.category === filter
  );

  const chip = (id: string, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        setFilter(id);
        setShown(PAGE_SIZE);
      }}
      className={`min-h-9 px-3 rounded-full border text-xs font-semibold cursor-pointer ${
        filter === id ? 'border-[#D97757] bg-[#F9EAE4] text-[#B35638]' : 'border-[#E8DFD1] text-[#6B5E52]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-3">
      {set.summary && <p className="text-sm text-[#2F2822] leading-relaxed">{set.summary}</p>}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[#6B5E52]">
          <span>
            첨삭 {set.items.length}곳 중 {handled}곳 처리했어요
          </span>
          <span>{formatSavedAt(set.createdAt)}</span>
        </div>
        <div className="h-2 rounded-full bg-[#EFE7DA] overflow-hidden">
          <div
            className="h-full bg-[#6E8B74] transition-all"
            style={{ width: `${set.items.length ? (handled / set.items.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {chip('남은 것', `남은 것 ${set.items.length - handled}`)}
        {categories.map(([c, n]) => chip(c, `${c} ${n}`))}
        {chip('모두', '모두')}
      </div>

      {list.length === 0 ? (
        <p className="rounded-2xl bg-[#EAF1EB] px-4 py-3 text-sm text-[#3C5B42]">
          {filter === '남은 것' ? '모든 첨삭을 처리했어요. 수고했어요!' : '이 종류에는 남은 첨삭이 없어요.'}
        </p>
      ) : (
        <ol className="space-y-3">
          {list.slice(0, shown).map((it) => (
            <li key={it.id} className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onGoToPage(it.pageId)}
                  className="text-xs font-semibold text-[#6B5E52] hover:underline cursor-pointer"
                >
                  {it.pageNumber}쪽 · {it.category}
                </button>
                {it.status !== 'open' && (
                  <span className="text-xs font-bold text-[#3C5B42]">
                    {it.status === 'applied' ? '넣었어요' : '넘겼어요'}
                  </span>
                )}
              </div>
              <p className="font-serif-book text-sm text-[#B35638] line-through decoration-1 leading-relaxed">
                {it.original}
              </p>
              {it.revised !== it.original && (
                <p className="font-serif-book text-sm text-[#3C5B42] bg-[#EAF1EB] rounded-xl px-3 py-2 leading-relaxed">
                  {it.revised}
                </p>
              )}
              {it.reason && <p className="text-sm text-[#2F2822] leading-relaxed">{it.reason}</p>}
              <div className="flex gap-2 pt-1">
                {it.status === 'open' ? (
                  <>
                    {it.revised !== it.original && (
                      <button
                        type="button"
                        onClick={() => onApply(it)}
                        className="inline-flex items-center gap-1 min-h-11 px-4 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-sm font-semibold cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        넣기
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSkip(it)}
                      className="min-h-11 px-4 rounded-xl border border-[#E8DFD1] text-sm font-semibold text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
                    >
                      {it.revised !== it.original ? '넘기기' : '확인했어요'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onReopen(it)}
                    className="inline-flex items-center gap-1 min-h-11 px-3 text-sm font-semibold text-[#6B5E52] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    다시 보기
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {list.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE_SIZE)}
          className="w-full min-h-11 rounded-xl border border-[#E8DFD1] text-sm font-semibold text-[#2F2822] hover:bg-[#FAF6EE] cursor-pointer"
        >
          더 보기 ({list.length - shown}개 남음)
        </button>
      )}
    </div>
  );
}

/* ---------- 판매 점검 ---------- */

export function MarketView({ check, onUseTitle }: { check: MarketCheck; onUseTitle?: (title: string) => void }) {
  const row = (label: string, value: string) =>
    value ? (
      <div className="space-y-0.5">
        <dt className="text-xs font-bold text-[#6B5E52]">{label}</dt>
        <dd className="text-sm text-[#2F2822] leading-relaxed">{value}</dd>
      </div>
    ) : null;
  return (
    <dl className="space-y-3">
      <p className="text-xs text-[#6B5E52]">
        {formatSavedAt(check.createdAt)} 판매 점검{check.generatedBy === 'demo' ? ' · 체험판 어림' : ''}
      </p>
      {row('누가 고를까요', check.targetReader)}
      {row('한 줄 소개 (다듬은 것)', check.oneLiner)}
      {row('비슷한 책과 다른 점', check.difference)}
      {check.titleIdeas.length > 0 && (
        <div className="space-y-1">
          <dt className="text-xs font-bold text-[#6B5E52]">제목 후보</dt>
          <dd className="flex flex-wrap gap-1.5">
            {check.titleIdeas.map((t) => (
              <button
                key={t}
                type="button"
                disabled={!onUseTitle}
                onClick={() => onUseTitle?.(t)}
                className="min-h-9 px-3 rounded-full border border-[#E8DFD1] text-sm text-[#2F2822] hover:bg-[#FAF6EE] cursor-pointer disabled:cursor-default"
                title={onUseTitle ? '이 제목으로 바꾸기' : undefined}
              >
                {t}
              </button>
            ))}
          </dd>
        </div>
      )}
      {row('표지 아이디어', check.coverIdea)}
      {check.risks.length > 0 && (
        <div className="space-y-1">
          <dt className="text-xs font-bold text-[#6B5E52]">조심할 점</dt>
          <dd>
            <ul className="space-y-1">
              {check.risks.map((r, i) => (
                <li key={i} className="text-sm text-[#2F2822] leading-relaxed">
                  • {r}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  );
}
