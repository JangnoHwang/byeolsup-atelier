import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RefreshCw, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { CURRICULUM_LESSONS } from '../../data/curriculum';
import { DAILY_PROMPTS } from '../../data/expressions';
import {
  countWritingDaysThisWeek,
  thisWeekKeys,
  todayKey,
  WEEKLY_GOAL_DAYS,
} from '../../services/extraStorage';
import type { DailyEntry } from '../../types';

const TEN_MINUTES = 10 * 60;
const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

/** 필사 문장: 아카데미 강의의 '살아나는 문장(After)' — 앱이 직접 쓴 예문 */
const COPY_SOURCES = CURRICULUM_LESSONS.map((l) => ({
  text: l.beforeAfter.after,
  from: `${l.order}강 「${l.practiceTitle}」 예문`,
}));

interface DailyTenMinutesProps {
  daily: DailyEntry[];
  onAdd: (entry: DailyEntry) => void;
  onRemove: (id: string) => void;
  onNotify: (message: string) => void;
  /** 이 글을 글쓰기 연습장에서 다듬기 */
  onPolish?: (text: string) => void;
}

function dayIndex(seed: number, length: number): number {
  return ((seed % length) + length) % length;
}

function formatClock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function DailyTenMinutes({ daily, onAdd, onRemove, onNotify, onPolish }: DailyTenMinutesProps) {
  const today = todayKey();
  const daySeed = Number(today.replace(/-/g, ''));
  const [kind, setKind] = useState<'prompt' | 'copy'>('prompt');
  const [promptIdx, setPromptIdx] = useState(() => dayIndex(daySeed, DAILY_PROMPTS.length));
  const [copyIdx, setCopyIdx] = useState(() => dayIndex(daySeed, COPY_SOURCES.length));
  const [text, setText] = useState('');
  const [remaining, setRemaining] = useState(TEN_MINUTES);
  const [running, setRunning] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    timerRef.current = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false);
          onNotify('10분이 지났어요. 수고했어요! 저장해 두세요.');
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [running, onNotify]);

  const weekKeys = useMemo(() => thisWeekKeys(), []);
  const writtenDays = useMemo(() => new Set(daily.map((d) => d.date)), [daily]);
  const weekCount = countWritingDaysThisWeek(daily);
  const todayCount = daily.filter((d) => d.date === today).length;

  const prompt =
    kind === 'prompt' ? DAILY_PROMPTS[promptIdx % DAILY_PROMPTS.length] : COPY_SOURCES[copyIdx].text;

  const handleSave = () => {
    if (!text.trim()) {
      onNotify('한 줄이라도 써야 저장할 수 있어요.');
      return;
    }
    onAdd({
      id: `daily-${Date.now()}`,
      date: today,
      kind,
      prompt,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    });
    setText('');
    setRunning(false);
    setRemaining(TEN_MINUTES);
    onNotify(
      weekCount + (writtenDays.has(today) ? 0 : 1) >= WEEKLY_GOAL_DAYS
        ? '저장했어요. 이번 주 목표를 채웠어요!'
        : '저장했어요. 오늘도 한 걸음!'
    );
  };

  return (
    <section className="atelier-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif-book font-bold text-lg text-[#2F2822] flex items-center gap-2">
            <Timer className="w-5 h-5 text-[#D97757]" />
            오늘의 10분
          </h3>
          <p className="text-xs text-[#6B5E52] mt-0.5">
            일주일에 {WEEKLY_GOAL_DAYS}일, 10분만 써요. 하루 빠져도 괜찮아요.
          </p>
        </div>
        {/* 이번 주 쓴 날 */}
        <div className="flex items-center gap-1.5" aria-label={`이번 주 ${weekCount}일 씀`}>
          {weekKeys.map((k, i) => {
            const done = writtenDays.has(k);
            const isToday = k === today;
            return (
              <span
                key={k}
                className={`w-7 h-7 rounded-full text-[11px] font-bold flex items-center justify-center border ${
                  done
                    ? 'bg-[#6E8B74] border-[#6E8B74] text-white'
                    : isToday
                    ? 'border-[#D97757] text-[#D97757] bg-[#FFFDF9]'
                    : 'border-[#E8DFD1] text-[#8B7B6B] bg-[#FAF6EE]'
                }`}
              >
                {WEEKDAY_LABELS[i]}
              </span>
            );
          })}
          <span className="ml-1 text-xs font-bold text-[#44634A] whitespace-nowrap">
            {weekCount}/{WEEKLY_GOAL_DAYS}일
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-1.5">
        {(
          [
            { id: 'prompt', label: '글감으로 쓰기' },
            { id: 'copy', label: '좋은 문장 옮겨 쓰기(필사)' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setKind(m.id)}
            className={`min-h-11 rounded-xl text-xs font-bold cursor-pointer ${
              kind === m.id ? 'bg-[#D97757] text-white' : 'text-[#6B5E52]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <p className="font-serif-book text-base text-[#2F2822] leading-relaxed whitespace-pre-line">
            {kind === 'prompt' ? `“${prompt}”` : prompt}
          </p>
          <button
            type="button"
            onClick={() =>
              kind === 'prompt'
                ? setPromptIdx((i) => (i + 1) % DAILY_PROMPTS.length)
                : setCopyIdx((i) => (i + 1) % COPY_SOURCES.length)
            }
            className="shrink-0 inline-flex items-center gap-1 min-h-9 px-2 rounded-lg text-xs text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            다른 것
          </button>
        </div>
        {kind === 'copy' && (
          <p className="text-[11px] text-[#8B7B6B]">
            {COPY_SOURCES[copyIdx].from} · 손으로 옮겨 쓰며 쉼표와 낱말 고르는 법을 몸에 익혀요.
          </p>
        )}
      </div>

      <textarea
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={kind === 'prompt' ? '떠오르는 대로 써 보세요. 고치지 말고 끝까지.' : '위 문장을 그대로 옮겨 써 보세요.'}
        className="w-full rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 text-sm font-serif-book text-[#2F2822] leading-relaxed focus:outline-none focus:border-[#D97757]"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg font-bold text-[#2F2822] w-14">{formatClock(remaining)}</span>
          <button
            type="button"
            onClick={() => setRunning((v) => !v)}
            className="inline-flex items-center gap-1 min-h-11 px-3 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] text-xs font-semibold text-[#2F2822] cursor-pointer"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? '멈춤' : remaining === TEN_MINUTES ? '10분 시작' : '이어서'}
          </button>
          {remaining !== TEN_MINUTES && (
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemaining(TEN_MINUTES);
              }}
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
              aria-label="시간 처음으로"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {daily.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="min-h-11 px-3 rounded-xl text-xs font-semibold text-[#6B5E52] hover:bg-[#FAF6EE] cursor-pointer"
            >
              {showHistory ? '지난 기록 접기' : `지난 기록 ${daily.length}개`}
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-xs font-semibold cursor-pointer"
          >
            저장{todayCount > 0 ? ` (오늘 ${todayCount}번째 +1)` : ''}
          </button>
        </div>
      </div>

      {showHistory && (
        <ul className="space-y-2 max-h-[360px] overflow-y-auto">
          {daily.slice(0, 30).map((d) => (
            <li key={d.id} className="rounded-2xl border border-[#E8DFD1] bg-[#FAF6EE]/60 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#8B7B6B]">
                <span>
                  {d.date} · {d.kind === 'copy' ? '필사' : '글감'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('이 기록을 지울까요?')) onRemove(d.id);
                  }}
                  className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
                  aria-label="기록 지우기"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {d.kind === 'prompt' && <p className="text-[11px] text-[#6B5E52]">“{d.prompt}”</p>}
              <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line line-clamp-4">
                {d.text}
              </p>
              {onPolish && (
                <button
                  type="button"
                  onClick={() => onPolish(d.text)}
                  className="min-h-11 px-2 text-sm font-semibold text-[#B35638] hover:underline cursor-pointer"
                >
                  이 글 연습장에서 다듬기 →
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
