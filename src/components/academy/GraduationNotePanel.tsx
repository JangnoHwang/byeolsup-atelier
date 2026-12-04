import { useState } from 'react';
import { ChevronDown, ChevronUp, Feather, NotebookPen, Trash2 } from 'lucide-react';
import { CURRICULUM_LESSONS } from '../../data/curriculum';
import type { AuthorSettings, GraduationNote, LessonProgress, StoryBook } from '../../types';

/** 4막(기승전결) × 3 = 12장면 뼈대 */
const TWELVE_SCENES: string[] = [
  '기① 주인공의 평소 모습과 모자란 것(결핍)',
  '기② 바라는 것이 생기는 사건',
  '기③ 주인공이 처음 움직이기 시작함',
  '승① 첫 번째 시도와 작은 실패',
  '승② 돕는 이나 가로막는 이를 만남',
  '승③ 두 번째 시도, 문제가 더 커짐',
  '전① 가장 큰 위기',
  '전② 모든 게 끝난 것 같은 순간',
  '전③ 주인공이 스스로 깨닫고 다시 일어섬',
  '결① 주인공이 직접 문제를 풂',
  '결② 달라진 주인공의 모습',
  '결③ 첫 장면과 이어지는 여운',
];

const UNLOCK_LESSON_ID = 'lesson-8';

interface GraduationNotePanelProps {
  graduation: GraduationNote;
  lessonProgress: Record<string, LessonProgress>;
  books: StoryBook[];
  settings: AuthorSettings;
  onUpdateGraduation: (updater: (prev: GraduationNote) => GraduationNote) => void;
  onSaveBook: (book: StoryBook) => Promise<StoryBook>;
  onOpenInWorkshop: (bookId: string) => void;
  onSelectLesson: (lessonId: string) => void;
  onNotify: (message: string) => void;
}

/** 노트를 집필실 설계 메모 글로 */
function buildOutlineNote(graduation: GraduationNote): string {
  const parts = CURRICULUM_LESSONS.filter((l) => graduation.entries[l.id]).map(
    (l) => `■ ${l.order}강 ${l.practiceTitle}\n${graduation.entries[l.id].text.trim()}`
  );
  return [`《${graduation.title}》 졸업 작품 노트`, ...parts].join('\n\n');
}

export function GraduationNotePanel({
  graduation,
  lessonProgress,
  books,
  settings,
  onUpdateGraduation,
  onSaveBook,
  onOpenInWorkshop,
  onSelectLesson,
  onNotify,
}: GraduationNotePanelProps) {
  const [open, setOpen] = useState(false);
  const entries = CURRICULUM_LESSONS.filter((l) => graduation.entries[l.id]);
  const unlocked = Boolean(lessonProgress[UNLOCK_LESSON_ID]?.completed);
  const linkedBook = graduation.transferredBookId
    ? books.find((b) => b.id === graduation.transferredBookId)
    : undefined;

  const handleTransfer = async () => {
    if (entries.length === 0) {
      onNotify('먼저 강의 실습 글을 「졸업 작품 노트에 담기」로 모아 주세요.');
      return;
    }
    const outlineNote = buildOutlineNote(graduation);
    if (linkedBook) {
      await onSaveBook({ ...linkedBook, outlineNote });
      onNotify('집필실 원고의 설계 메모를 새 노트로 바꿨어요. 원고 글은 그대로예요.');
      onOpenInWorkshop(linkedBook.id);
      return;
    }
    const now = new Date().toISOString();
    const stamp = Date.now();
    const book: StoryBook = {
      id: `book-${stamp}`,
      title: graduation.title,
      subtitle: '졸업 작품',
      authorName: settings.authorName,
      ageGroup: settings.defaultAgeGroup,
      artStyle: settings.defaultArtStyle,
      theme: '',
      moral: '',
      characterIds: [],
      worldIds: [],
      characterBiblePrompt: '',
      pages: TWELVE_SCENES.map((scene, i) => ({
        id: `page-${stamp}-${i + 1}`,
        pageNumber: i + 1,
        text: '',
        sceneDescription: scene,
        imagePrompt: '',
        narrationNote: '',
      })),
      outlineNote,
      createdAt: now,
      updatedAt: now,
    };
    await onSaveBook(book);
    onUpdateGraduation((prev) => ({ ...prev, transferredBookId: book.id }));
    onNotify('12장면 뼈대를 집필실에 펼쳤어요. 왼쪽 「졸업 작품 노트」를 보며 한 장면씩 써 보세요.');
    onOpenInWorkshop(book.id);
  };

  return (
    <section className="atelier-card rounded-3xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer"
        aria-expanded={open}
      >
        <span className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#FCF4DF] text-[#8A6719] flex items-center justify-center shrink-0">
            <NotebookPen className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0">
            <span className="block font-serif-book font-bold text-base text-[#2F2822]">
              졸업 작품 노트 · 《{graduation.title}》
            </span>
            <span className="block text-xs text-[#6B5E52]">
              강의 실습을 한 작품으로 모아요 — {entries.length}개 강 담김
              {linkedBook ? ' · 집필실에서 쓰는 중' : ''}
            </span>
          </span>
        </span>
        {open ? <ChevronUp className="w-5 h-5 text-[#6B5E52]" /> : <ChevronDown className="w-5 h-5 text-[#6B5E52]" />}
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4 border-t border-[#EFE7DA] pt-4">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-[#2F2822]">작품 제목 (나중에 바꿔도 돼요)</span>
            <input
              value={graduation.title}
              onChange={(e) => onUpdateGraduation((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-sm font-serif-book font-bold text-[#2F2822]"
            />
          </label>

          {entries.length === 0 ? (
            <p className="text-sm text-[#6B5E52] rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-4 leading-relaxed">
              아직 담은 글이 없어요. 강의마다 실습 칸 아래 「졸업 작품 노트에 담기」를 누르면, 같은 작품을 향해 쓴 씨앗·주인공·세계·뼈대가 여기에 차곡차곡 모여요.
            </p>
          ) : (
            <ul className="space-y-2">
              {entries.map((l) => (
                <li key={l.id} className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectLesson(l.id)}
                      className="text-xs font-bold text-[#D97757] hover:underline cursor-pointer text-left"
                    >
                      {l.order}강 · {l.practiceTitle}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateGraduation((prev) => {
                          const next = { ...prev.entries };
                          delete next[l.id];
                          return { ...prev, entries: next };
                        })
                      }
                      className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-[#8B7B6B] hover:bg-[#FAF6EE] cursor-pointer"
                      aria-label={`${l.order}강 글 노트에서 빼기`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="font-serif-book text-sm text-[#2F2822] leading-relaxed whitespace-pre-line line-clamp-6">
                    {graduation.entries[l.id].text}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="rounded-2xl bg-[#FCF4DF]/60 border border-[#EED9A1] p-4 space-y-2">
            <div className="text-xs font-bold text-[#8A6719]">12장면 뼈대로 옮겨 집필실에서 쓰기</div>
            <p className="text-xs text-[#6B5E52] leading-relaxed">
              기승전결을 세 장면씩 나눈 12쪽 원고지를 만들고, 이 노트를 왼쪽 설계 메모로 붙여 줘요. 글은 비어 있어요 — 내가 씁니다.
            </p>
            {!unlocked && !linkedBook && (
              <p className="text-[11px] text-[#8A6719]">8강(기승전결 4막 구조)을 수료하면 옮길 수 있어요.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!unlocked && !linkedBook}
                onClick={() => void handleTransfer()}
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Feather className="w-4 h-4" />
                {linkedBook ? '설계 메모 새로 붙이고 집필실 열기' : '12장면 뼈대로 옮기기'}
              </button>
              {linkedBook && (
                <button
                  type="button"
                  onClick={() => onOpenInWorkshop(linkedBook.id)}
                  className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-[#2F2822] text-xs font-semibold cursor-pointer"
                >
                  집필실에서 이어 쓰기
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
