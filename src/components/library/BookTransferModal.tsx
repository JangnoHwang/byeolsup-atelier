import { useRef, useState } from 'react';
import { ArrowLeftRight, ClipboardCopy, Download, FileUp } from 'lucide-react';
import {
  copyText,
  downloadTextFile,
  isNativeApp,
  readFileAsText,
  safeFileName,
} from '../../services/fileExport';
import { normalizeBook } from '../../services/storage';
import type { StoryBook } from '../../types';
import { fieldClass, ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

const BOOK_FILE_APP = 'byeolsup-atelier-book';

interface BookTransferModalProps {
  /** 보낼 원고 (없으면 받기만) */
  book?: StoryBook | null;
  books: StoryBook[];
  onImportBook: (book: StoryBook) => Promise<unknown>;
  onClose: () => void;
  onNotify: (message: string) => void;
}

function stripImages(book: StoryBook): StoryBook {
  return {
    ...book,
    coverImageUrl: book.coverImageUrl?.startsWith('data:') ? undefined : book.coverImageUrl,
    pages: book.pages.map((p) => ({
      ...p,
      imageUrl: p.imageUrl?.startsWith('data:') ? undefined : p.imageUrl,
    })),
  };
}

export function bookToTransferJson(book: StoryBook, withImages: boolean): string {
  return JSON.stringify(
    {
      app: BOOK_FILE_APP,
      version: 1,
      exportedAt: new Date().toISOString(),
      book: withImages ? book : stripImages(book),
    },
    null,
    withImages ? 0 : 2
  );
}

function parseTransfer(text: string): StoryBook {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    throw new Error('원고 파일(또는 복사한 글)이 아니에요. 처음부터 끝까지 그대로 붙여 넣었는지 확인해 주세요.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('원고를 찾지 못했어요.');
  const env = parsed as Record<string, unknown>;
  if (env.app === 'byeolsup-atelier' && env.data) {
    throw new Error('이건 전체 백업 파일이에요. 설정 → 「백업 불러오기」에서 열어 주세요.');
  }
  const book = normalizeBook(env.app === BOOK_FILE_APP ? env.book : parsed);
  if (!book) throw new Error('원고를 찾지 못했어요.');
  return { ...book, isSample: undefined };
}

export function BookTransferModal({ book, books, onImportBook, onClose, onNotify }: BookTransferModalProps) {
  const [tab, setTab] = useState<'send' | 'receive'>(book ? 'send' : 'receive');
  const [withImages, setWithImages] = useState(false);
  const [pasted, setPasted] = useState('');
  const [pending, setPending] = useState<StoryBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const native = isNativeApp();

  const handleDownload = () => {
    if (!book) return;
    downloadTextFile(
      `${safeFileName(book.title)}.byeolsup.json`,
      bookToTransferJson(book, withImages),
      'application/json'
    );
    onNotify('원고 파일을 저장했어요. 다른 기기에서 「원고 받기」로 여세요.');
  };

  const handleCopy = async () => {
    if (!book) return;
    const ok = await copyText(bookToTransferJson(book, false));
    onNotify(ok ? '원고를 글자로 복사했어요. 메신저로 보낸 뒤 다른 기기에서 붙여 넣으세요.' : '복사하지 못했어요.');
  };

  const accept = (text: string) => {
    setError(null);
    try {
      setPending(parseTransfer(text));
    } catch (err) {
      setPending(null);
      setError(err instanceof Error ? err.message : '원고를 읽지 못했어요.');
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      accept(await readFileAsText(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : '파일을 읽지 못했어요.');
    }
  };

  const existing = pending ? books.find((b) => b.id === pending.id) : undefined;

  const finishImport = async (mode: 'replace' | 'copy') => {
    if (!pending) return;
    const now = new Date().toISOString();
    const toSave: StoryBook =
      mode === 'replace'
        ? pending
        : {
            ...pending,
            id: `book-${Date.now()}`,
            title: existing ? `${pending.title} (옮겨 온 원고)` : pending.title,
            createdAt: now,
          };
    try {
      await onImportBook(toSave);
      onNotify(`《${toSave.title}》 원고를 이 기기에 넣었어요.`);
      onClose();
    } catch {
      // 실패 알림은 스토어가 띄움
    }
  };

  return (
    <ModalShell
      title="원고 옮기기"
      subtitle="휴대폰 ↔ 컴퓨터로 원고 한 편을 옮겨요"
      icon={<ArrowLeftRight className="w-5 h-5 text-[#675785]" />}
      onClose={onClose}
      widthClass="max-w-2xl"
    >
      {book && (
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-1.5 mb-5">
          {(['send', 'receive'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`min-h-11 rounded-xl text-xs font-bold cursor-pointer ${
                tab === t ? 'bg-[#675785] text-white' : 'text-[#6B5E52]'
              }`}
            >
              {t === 'send' ? '이 원고 보내기' : '원고 받기'}
            </button>
          ))}
        </div>
      )}

      {tab === 'send' && book ? (
        <div className="space-y-4">
          <p className="text-sm text-[#2F2822]">
            《{book.title}》 · {book.pages.length}쪽
          </p>
          {!native && (
            <div className="rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
              <div className="text-xs font-bold text-[#2F2822]">1. 파일로 보내기 (컴퓨터에서 좋아요)</div>
              <label className="flex items-center gap-2 text-xs text-[#2F2822]">
                <input
                  type="checkbox"
                  checked={withImages}
                  onChange={(e) => setWithImages(e.target.checked)}
                  className="accent-[#675785]"
                />
                내가 넣은 그림도 함께 (파일이 커져요)
              </label>
              <button type="button" onClick={handleDownload} className={primaryBtn}>
                <Download className="w-4 h-4" />
                원고 파일 저장
              </button>
            </div>
          )}
          <div className="rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
            <div className="text-xs font-bold text-[#2F2822]">
              {native ? '글자로 복사해서 보내기' : '2. 글자로 복사해서 보내기 (휴대폰에서 좋아요)'}
            </div>
            <p className="text-xs text-[#6B5E52] leading-relaxed">
              복사한 뒤 카카오톡 '나와의 채팅'이나 메일로 보내고, 다른 기기의 「원고 받기」 칸에 붙여 넣으세요. 그림은 빠져요.
            </p>
            <button type="button" onClick={() => void handleCopy()} className={secondaryBtn}>
              <ClipboardCopy className="w-4 h-4" />
              글자로 복사
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
            <div className="text-xs font-bold text-[#2F2822]">원고 파일 열기</div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className={secondaryBtn}>
              <FileUp className="w-4 h-4" />
              파일 고르기
            </button>
          </div>
          <div className="rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
            <div className="text-xs font-bold text-[#2F2822]">또는 복사한 글 붙여 넣기</div>
            <textarea
              rows={5}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder='{"app":"byeolsup-atelier-book", ... 로 시작하는 글'
              className={`${fieldClass} font-mono text-xs`}
            />
            <button
              type="button"
              disabled={!pasted.trim()}
              onClick={() => accept(pasted)}
              className={secondaryBtn}
            >
              붙여 넣은 글 읽기
            </button>
          </div>

          {error && (
            <p className="rounded-xl bg-[#FDF1EC] border border-[#E8B4A0] px-3 py-2 text-xs text-[#7A3B22]">{error}</p>
          )}

          {pending && (
            <div className="rounded-2xl border border-[#675785]/50 bg-[#F0EDF6]/50 p-4 space-y-3">
              <p className="text-sm text-[#2F2822]">
                《{pending.title}》 · {pending.pages.length}쪽을 찾았어요.
              </p>
              {existing ? (
                <>
                  <p className="text-xs text-[#6B5E52]">이 기기에 같은 원고가 이미 있어요. 어떻게 할까요?</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void finishImport('copy')} className={primaryBtn}>
                      따로 하나 더 넣기
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('이 기기의 원고를 옮겨 온 원고로 바꿀까요? 이 기기에서 고친 내용은 사라져요.')) {
                          void finishImport('replace');
                        }
                      }}
                      className={secondaryBtn}
                    >
                      이 기기 원고를 바꾸기
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => void finishImport('replace')} className={primaryBtn}>
                  이 기기에 넣기
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
