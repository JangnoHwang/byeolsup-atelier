import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Mailbox, Pencil, Plus, Trash2 } from 'lucide-react';
import { findDuplicateSubmissions, todayKey } from '../../services/extraStorage';
import type { StoryBook, SubmissionRecord, SubmissionStatus } from '../../types';
import { fieldClass, ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

const STATUS_META: Record<SubmissionStatus, { label: string; className: string }> = {
  preparing: { label: '준비 중', className: 'bg-[#FAF6EE] text-[#6B5E52] border-[#E8DFD1]' },
  submitted: { label: '냈어요', className: 'bg-[#F9EAE4] text-[#B35638] border-[#ECCAC0]' },
  waiting: { label: '결과 기다림', className: 'bg-[#FCF4DF] text-[#8A6719] border-[#EED9A1]' },
  accepted: { label: '당선·계약', className: 'bg-[#EAF1EB] text-[#3C5B42] border-[#C9DEC9]' },
  rejected: { label: '이번엔 아님', className: 'bg-[#F0EDF6] text-[#675785] border-[#DDD5EB]' },
};

type Filter = 'all' | 'active' | 'done';

interface SubmissionLogViewProps {
  records: SubmissionRecord[];
  books: StoryBook[];
  onSave: (record: SubmissionRecord) => void;
  onDelete: (id: string) => void;
  onNotify: (message: string) => void;
}

function daysUntil(date: string | undefined): number | null {
  if (!date) return null;
  const target = new Date(`${date}T00:00:00`);
  const today = new Date(`${todayKey()}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function emptyRecord(): SubmissionRecord {
  const now = new Date().toISOString();
  return {
    id: `sub-${Date.now()}`,
    bookTitle: '',
    target: '',
    kind: 'contest',
    status: 'preparing',
    guidelines: '',
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function SubmissionLogView({ records, books, onSave, onDelete, onNotify }: SubmissionLogViewProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<SubmissionRecord | null>(null);
  const duplicates = useMemo(() => findDuplicateSubmissions(records), [records]);
  const myBooks = books.filter((b) => !b.isSample);

  const sorted = useMemo(() => {
    const list = records.filter((r) =>
      filter === 'all'
        ? true
        : filter === 'active'
        ? r.status === 'preparing' || r.status === 'submitted' || r.status === 'waiting'
        : r.status === 'accepted' || r.status === 'rejected'
    );
    // 준비 중인 것은 마감 빠른 순, 나머지는 최근 고친 순
    return [...list].sort((a, b) => {
      if (a.status === 'preparing' && b.status === 'preparing') {
        return (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999');
      }
      if (a.status === 'preparing') return -1;
      if (b.status === 'preparing') return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [records, filter]);

  const upcoming = records
    .filter((r) => r.status === 'preparing')
    .map((r) => ({ r, d: daysUntil(r.deadline) }))
    .filter((x) => x.d !== null && x.d >= 0 && x.d <= 14);

  const handleSaveEditing = () => {
    if (!editing) return;
    if (!editing.target.trim()) {
      onNotify('어디에 내는지(공모전·출판사 이름)를 적어 주세요.');
      return;
    }
    const book = myBooks.find((b) => b.id === editing.bookId);
    const record: SubmissionRecord = {
      ...editing,
      bookTitle: book ? book.title : editing.bookTitle,
      submittedAt:
        editing.status !== 'preparing' && !editing.submittedAt ? todayKey() : editing.submittedAt,
    };
    onSave(record);
    // 같은 원고가 다른 곳에도 나가 있으면 알림
    if (record.bookId && (record.status === 'submitted' || record.status === 'waiting')) {
      const others = records.filter(
        (r) =>
          r.id !== record.id &&
          r.bookId === record.bookId &&
          (r.status === 'submitted' || r.status === 'waiting')
      );
      if (others.length > 0) {
        onNotify(
          `같은 원고가 ${others.map((o) => o.target).join(', ')}에도 나가 있어요. 공모전은 중복 응모를 막는 곳이 많으니 요강을 확인하세요.`
        );
      } else {
        onNotify('투고 기록을 저장했어요.');
      }
    } else {
      onNotify('투고 기록을 저장했어요.');
    }
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="atelier-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-[#B35638]">투고 기록장</span>
          <h2 className="text-2xl font-bold font-serif-book text-[#2F2822] mt-1">언제, 어디에, 무엇을 냈는지</h2>
          <p className="text-sm text-[#6B5E52] mt-1">마감일과 요강을 적어 두고, 결과를 기다리는 동안 다음 원고를 써요.</p>
        </div>
        <button type="button" onClick={() => setEditing(emptyRecord())} className={primaryBtn}>
          <Plus className="w-4 h-4" />
          새 기록 적기
        </button>
      </div>

      {upcoming.length > 0 && (
        <div className="rounded-2xl bg-[#FCF4DF] border border-[#EED9A1] px-4 py-3 text-sm text-[#6B4E12] flex items-start gap-2">
          <CalendarClock className="w-5 h-5 shrink-0" />
          <div className="space-y-0.5">
            {upcoming.map(({ r, d }) => (
              <p key={r.id}>
                <strong>{r.target}</strong> 마감 {d === 0 ? '오늘' : `${d}일 남음`} ({r.deadline})
              </p>
            ))}
          </div>
        </div>
      )}

      {duplicates.size > 0 && (
        <div className="rounded-2xl bg-[#FDF1EC] border border-[#E8B4A0] px-4 py-3 text-sm text-[#7A3B22] flex items-start gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p>
            같은 원고를 두 곳 이상에 동시에 내고 기다리는 중이에요 (
            {[...duplicates].map((id) => `《${myBooks.find((b) => b.id === id)?.title ?? '원고'}》`).join(', ')}).
            공모전은 다른 곳과 중복 응모를 막는 경우가 많으니 요강을 꼭 확인하세요.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `전체 ${records.length}` },
            { id: 'active', label: '진행 중' },
            { id: 'done', label: '결과 나옴' },
          ] as { id: Filter; label: string }[]
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-10 px-3.5 rounded-xl text-xs font-semibold cursor-pointer ${
              filter === f.id ? 'bg-[#2F2822] text-white' : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {sorted.length === 0 ? (
        <div className="atelier-card rounded-3xl p-10 text-center space-y-3">
          <Mailbox className="w-10 h-10 mx-auto text-[#C9B8A6]" />
          <p className="text-sm text-[#6B5E52]">
            아직 기록이 없어요. 내고 싶은 공모전이나 출판사가 생기면 마감일과 요강부터 적어 두세요.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sorted.map((r) => {
            const d = daysUntil(r.deadline);
            const meta = STATUS_META[r.status];
            return (
              <li key={r.id} className="atelier-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#8B7B6B]">{r.kind === 'contest' ? '공모전' : '출판사 투고'}</div>
                    <div className="font-serif-book font-bold text-base text-[#2F2822] truncate">{r.target}</div>
                    <div className="text-xs text-[#6B5E52] truncate">
                      {r.bookTitle ? `《${r.bookTitle}》` : '원고 미정'}
                    </div>
                  </div>
                  <span className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full border ${meta.className}`}>
                    {meta.label}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#6B5E52]">
                  {r.deadline && (
                    <span className={d !== null && d >= 0 && d <= 7 && r.status === 'preparing' ? 'font-bold text-[#B35638]' : ''}>
                      마감 {r.deadline}
                      {r.status === 'preparing' && d !== null ? (d >= 0 ? ` (D-${d})` : ' (지남)') : ''}
                    </span>
                  )}
                  {r.submittedAt && <span>낸 날 {r.submittedAt}</span>}
                  {r.resultDate && <span>발표 {r.resultDate}</span>}
                </div>
                {r.bookId && duplicates.has(r.bookId) && (r.status === 'submitted' || r.status === 'waiting') && (
                  <p className="text-[11px] font-semibold text-[#B35638]">같은 원고가 다른 곳에도 나가 있어요</p>
                )}
                {r.guidelines && (
                  <p className="text-xs text-[#2F2822] bg-[#FAF6EE] rounded-xl px-3 py-2 whitespace-pre-line line-clamp-4">
                    {r.guidelines}
                  </p>
                )}
                {r.notes && <p className="text-xs text-[#6B5E52] whitespace-pre-line line-clamp-3">{r.notes}</p>}
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing(r)}
                    className="inline-flex items-center gap-1 min-h-10 px-3 rounded-lg text-xs font-semibold text-[#2F2822] hover:bg-[#FAF6EE] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    고치기
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`「${r.target}」 기록을 지울까요?`)) onDelete(r.id);
                    }}
                    className="inline-flex items-center gap-1 min-h-10 px-3 rounded-lg text-xs font-semibold text-[#B35638] hover:bg-[#F9EAE4] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    지우기
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <ModalShell
          title={records.some((r) => r.id === editing.id) ? '투고 기록 고치기' : '새 투고 기록'}
          icon={<Mailbox className="w-5 h-5 text-[#B35638]" />}
          onClose={() => setEditing(null)}
          widthClass="max-w-xl"
          footer={
            <>
              <button type="button" onClick={() => setEditing(null)} className={secondaryBtn}>
                취소
              </button>
              <button type="button" onClick={handleSaveEditing} className={primaryBtn}>
                저장
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(['contest', 'publisher'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEditing({ ...editing, kind: k })}
                  className={`min-h-11 rounded-xl text-xs font-bold border cursor-pointer ${
                    editing.kind === k ? 'border-[#D97757] bg-[#F9EAE4] text-[#B35638]' : 'border-[#E8DFD1] text-[#6B5E52]'
                  }`}
                >
                  {k === 'contest' ? '공모전' : '출판사 투고'}
                </button>
              ))}
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#2F2822]">어디에 (공모전·출판사 이름)</span>
              <input
                value={editing.target}
                onChange={(e) => setEditing({ ...editing, target: e.target.value })}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#2F2822]">어떤 원고</span>
              <select
                value={editing.bookId ?? ''}
                onChange={(e) => {
                  const book = myBooks.find((b) => b.id === e.target.value);
                  setEditing({ ...editing, bookId: book?.id, bookTitle: book?.title ?? '' });
                }}
                className={fieldClass}
              >
                <option value="">아직 안 정함</option>
                {myBooks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#2F2822]">상태</span>
              <select
                value={editing.status}
                onChange={(e) => setEditing({ ...editing, status: e.target.value as SubmissionStatus })}
                className={fieldClass}
              >
                {(Object.keys(STATUS_META) as SubmissionStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">마감일</span>
                <input
                  type="date"
                  value={editing.deadline ?? ''}
                  onChange={(e) => setEditing({ ...editing, deadline: e.target.value || undefined })}
                  className={fieldClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">낸 날</span>
                <input
                  type="date"
                  value={editing.submittedAt ?? ''}
                  onChange={(e) => setEditing({ ...editing, submittedAt: e.target.value || undefined })}
                  className={fieldClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">발표일</span>
                <input
                  type="date"
                  value={editing.resultDate ?? ''}
                  onChange={(e) => setEditing({ ...editing, resultDate: e.target.value || undefined })}
                  className={fieldClass}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#2F2822]">요강·투고 안내 메모</span>
              <textarea
                rows={4}
                value={editing.guidelines}
                onChange={(e) => setEditing({ ...editing, guidelines: e.target.value })}
                placeholder="부문, 분량(원고지 매수), 파일 형식, 익명 여부, 중복 응모 규정, AI 사용 규정, 보내는 곳"
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#2F2822]">메모</span>
              <textarea
                rows={2}
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className={fieldClass}
              />
            </label>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
