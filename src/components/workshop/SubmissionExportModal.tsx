import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ClipboardCopy, FileText, Info, Printer, Send } from 'lucide-react';
import {
  copyText,
  downloadTextFile,
  isNativeApp,
  safeFileName,
} from '../../services/fileExport';
import {
  buildManuscript,
  checkManuscript,
  defaultSubmissionInfo,
  manuscriptToPlainText,
  manuscriptToWordHtml,
  type ManuscriptDoc,
} from '../../services/manuscriptFormat';
import { NATIVE_PRINT_HINT, PRINT_FAILED_MESSAGE, printCurrentPage } from '../../services/printService';
import type { StoryBook, SubmissionInfo } from '../../types';
import { fieldClass, ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

interface SubmissionExportModalProps {
  book: StoryBook;
  onChangeSubmission: (info: SubmissionInfo) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
  /** 투고 기록장에 이 원고를 적으러 가기 */
  onOpenSubmissionLog?: () => void;
}

export function SubmissionExportModal({
  book,
  onChangeSubmission,
  onClose,
  onNotify,
  onOpenSubmissionLog,
}: SubmissionExportModalProps) {
  const [info, setInfo] = useState<SubmissionInfo>(
    () => book.submission ?? defaultSubmissionInfo(book)
  );
  const [includeSceneNotes, setIncludeSceneNotes] = useState(false);
  const [view, setView] = useState<'form' | 'preview'>('form');
  const native = isNativeApp();

  // 고칠 때마다 책에 담는다 (집필실 자동 저장이 저장)
  useEffect(() => {
    onChangeSubmission(info);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  const doc = useMemo(
    () => buildManuscript(book, info, { includeSceneNotes }),
    [book, info, includeSceneNotes]
  );
  const warnings = useMemo(() => checkManuscript(book, info, doc), [book, info, doc]);

  const patch = (p: Partial<SubmissionInfo>) => setInfo((prev) => ({ ...prev, ...p }));

  const handlePrint = () => {
    document.body.classList.add('printing-manuscript');
    const cleanup = () => {
      document.body.classList.remove('printing-manuscript');
      window.removeEventListener('afterprint', cleanup);
    };
    if (native) {
      // 안드로이드 인쇄 창이 닫힐 때까지 원고 인쇄 화면을 그대로 둔다
      onNotify(NATIVE_PRINT_HINT);
      window.setTimeout(() => {
        printCurrentPage(`${doc.title}_투고원고`)
          .catch(() => onNotify(PRINT_FAILED_MESSAGE))
          .finally(cleanup);
      }, 120);
      return;
    }
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      // afterprint 가 안 오는 브라우저 대비
      window.setTimeout(cleanup, 4000);
    }, 120);
  };

  const handleWord = () => {
    downloadTextFile(
      `${safeFileName(doc.title)}_투고원고.doc`,
      manuscriptToWordHtml(doc),
      'application/msword'
    );
    onNotify('Word 파일(.doc)로 저장했어요. 한글(HWP)에서도 열 수 있어요.');
  };

  const handleCopy = async () => {
    const ok = await copyText(manuscriptToPlainText(doc));
    onNotify(ok ? '원고를 글자로 복사했어요. 메일이나 한글 문서에 붙여 넣으세요.' : '복사하지 못했어요.');
  };

  return (
    <ModalShell
      title="투고 원고 만들기 (A4)"
      subtitle={`《${doc.title}》 · 바탕체 11pt · 줄 간격 160%`}
      icon={<Send className="w-5 h-5 text-[#D97757]" />}
      onClose={onClose}
      widthClass="max-w-4xl"
      footer={
        <>
          {onOpenSubmissionLog && (
            <button type="button" onClick={onOpenSubmissionLog} className={secondaryBtn}>
              투고 기록장에 적기
            </button>
          )}
          <button type="button" onClick={() => void handleCopy()} className={secondaryBtn}>
            <ClipboardCopy className="w-4 h-4" />
            글자로 복사
          </button>
          {!native && (
            <button type="button" onClick={handleWord} className={secondaryBtn}>
              <FileText className="w-4 h-4" />
              Word 파일로 저장
            </button>
          )}
          <button type="button" onClick={handlePrint} className={primaryBtn}>
            <Printer className="w-4 h-4" />
            인쇄 · PDF로 저장
          </button>
        </>
      }
    >
      {native && (
        <div className="mb-4 rounded-2xl bg-[#FCF4DF] border border-[#EED9A1] px-4 py-3 text-xs text-[#6B4E12] leading-relaxed">
          휴대폰 앱에서는 「인쇄 · PDF로 저장」을 누르면 안드로이드 인쇄 창이 열려요. 위쪽 프린터를
          &quot;PDF로 저장&quot;으로 고르면 PDF 파일이 생겨요. Word 파일은 컴퓨터에서 웹 주소(byeolsup-atelier.vercel.app)로 열어 만들어 주세요.
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-1.5 mb-5 md:hidden">
        {(['form', 'preview'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`min-h-11 rounded-xl text-xs font-bold cursor-pointer ${
              view === v ? 'bg-[#D97757] text-white' : 'text-[#6B5E52]'
            }`}
          >
            {v === 'form' ? '내용 적기' : 'A4 미리 보기'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 왼쪽: 내용 적기 */}
        <div className={`${view === 'form' ? 'block' : 'hidden'} md:block space-y-4`}>
          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-[#2F2822] mb-1">어디에 내나요?</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'contest', label: '공모전', sub: '익명 심사 — 이름을 뺍니다' },
                  { id: 'publisher', label: '출판사 투고', sub: '이름·연락처·작가 소개' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patch({ mode: m.id })}
                  className={`text-left rounded-2xl border p-3 cursor-pointer ${
                    info.mode === m.id
                      ? 'border-[#D97757] bg-[#F9EAE4]'
                      : 'border-[#E8DFD1] bg-[#FFFDF9]'
                  }`}
                >
                  <div className="text-sm font-bold text-[#2F2822]">{m.label}</div>
                  <div className="text-[11px] text-[#6B5E52] mt-0.5">{m.sub}</div>
                </button>
              ))}
            </div>
          </fieldset>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-[#2F2822]">부문</span>
            <select
              value={info.category}
              onChange={(e) => patch({ category: e.target.value as SubmissionInfo['category'] })}
              className={fieldClass}
            >
              <option value="picture-book">그림책 글 (장면별로 나눔)</option>
              <option value="short-story">단편동화 (이어지는 글)</option>
            </select>
          </label>

          {info.category === 'picture-book' && (
            <label className="flex items-start gap-2 text-xs text-[#2F2822]">
              <input
                type="checkbox"
                checked={includeSceneNotes}
                onChange={(e) => setIncludeSceneNotes(e.target.checked)}
                className="mt-0.5 accent-[#D97757]"
              />
              <span>장면마다 [그림 메모] 넣기 (집필실의 '장면 설명' 칸 내용)</span>
            </label>
          )}

          {info.mode === 'publisher' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">필명</span>
                <input value={info.penName} onChange={(e) => patch({ penName: e.target.value })} className={fieldClass} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#2F2822]">본명</span>
                <input value={info.realName} onChange={(e) => patch({ realName: e.target.value })} className={fieldClass} />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-bold text-[#2F2822]">연락처 (전화·메일)</span>
                <input value={info.contact} onChange={(e) => patch({ contact: e.target.value })} className={fieldClass} />
              </label>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-bold text-[#2F2822]">기획 의도 <span className="font-normal text-[#8B7B6B]">— 왜 이 이야기를, 누구에게 (3~5문장)</span></span>
            <textarea
              rows={4}
              value={info.intent}
              onChange={(e) => patch({ intent: e.target.value })}
              placeholder="예) 동생이 생긴 아이가 느끼는 서운함을, 혼내지 않고 꼭 안아 주는 이야기로 들려주고 싶었습니다."
              className={fieldClass}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-[#2F2822]">줄거리 <span className="font-normal text-[#8B7B6B]">— 결말까지 다 쓰기 (A4 반 쪽 안팎)</span></span>
            <textarea
              rows={6}
              value={info.synopsis}
              onChange={(e) => patch({ synopsis: e.target.value })}
              placeholder="심사위원과 편집자는 결말을 알고 싶어 해요. 숨기지 말고 끝까지 적어 주세요."
              className={fieldClass}
            />
          </label>

          {info.mode === 'publisher' && (
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#2F2822]">작가 소개 <span className="font-normal text-[#8B7B6B]">— 3~4줄</span></span>
              <textarea
                rows={3}
                value={info.authorBio}
                onChange={(e) => patch({ authorBio: e.target.value })}
                className={fieldClass}
              />
            </label>
          )}

          {warnings.length > 0 && (
            <ul className="space-y-1.5">
              {warnings.map((w, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    w.level === 'warn'
                      ? 'bg-[#FDF1EC] border border-[#E8B4A0] text-[#7A3B22]'
                      : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]'
                  }`}
                >
                  {w.level === 'warn' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{w.message}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-[#8B7B6B] leading-relaxed">
            공모전마다 원고 양식(글꼴·분량·파일 형식)이 달라요. 응모 요강을 먼저 확인하고, 요강이 이 양식과 다르면 요강을 따르세요.
          </p>
        </div>

        {/* 오른쪽: A4 미리 보기 */}
        <div className={`${view === 'preview' ? 'block' : 'hidden'} md:block`}>
          <div className="text-xs font-bold text-[#2F2822] mb-2">
            A4 미리 보기 · 원고지 약 {doc.sheets}매 ({doc.charCount.toLocaleString()}자)
          </div>
          <div className="rounded-2xl bg-[#EFE7DA] p-3 max-h-[60dvh] overflow-y-auto space-y-3">
            <ManuscriptPages doc={doc} variant="screen" />
          </div>
        </div>
      </div>

      {/* 인쇄 전용 (화면에는 안 보임) */}
      {createPortal(
        <div className="manuscript-print-root" aria-hidden="true">
          <ManuscriptPages doc={doc} variant="print" />
        </div>,
        document.body
      )}
    </ModalShell>
  );
}

function ManuscriptPages({ doc, variant }: { doc: ManuscriptDoc; variant: 'screen' | 'print' }) {
  const sheet =
    variant === 'screen'
      ? 'manuscript-sheet bg-white shadow-sm px-6 py-7 text-[13px]'
      : 'manuscript-sheet';
  const front = [
    { title: '기획 의도', text: doc.intent },
    { title: '줄거리', text: doc.synopsis },
    { title: '작가 소개', text: doc.authorBio },
  ].filter((s) => s.text);

  return (
    <>
      {/* 표지 */}
      <section className={`${sheet} manuscript-cover`}>
        <p className="ms-meta">{doc.categoryLabel}</p>
        <h1 className="ms-title">{doc.title}</h1>
        <p className="ms-meta">
          원고 분량: 200자 원고지 약 {doc.sheets}매 ({doc.charCount.toLocaleString()}자
          {doc.body.length > 1 ? `, ${doc.sceneCount}장면` : ''})
        </p>
        {doc.anonymous ? (
          <p className="ms-meta">익명 심사용 원고 — 이름과 연락처는 응모 신청서에 따로 적습니다.</p>
        ) : (
          doc.identityLines.map((l) => (
            <p key={l} className="ms-meta">
              {l}
            </p>
          ))
        )}
      </section>

      {front.length > 0 && (
        <section className={sheet}>
          {front.map((s) => (
            <div key={s.title} className="ms-block">
              <h2 className="ms-h2">{s.title}</h2>
              {s.text
                .split('\n')
                .filter(Boolean)
                .map((t, i) => (
                  <p key={i} className="ms-p">
                    {t}
                  </p>
                ))}
            </div>
          ))}
        </section>
      )}

      <section className={sheet}>
        <h2 className="ms-h2 ms-center">{doc.title}</h2>
        {doc.body.map((block, bi) => (
          <div key={bi} className="ms-block">
            {block.label && <h3 className="ms-h3">{block.label}</h3>}
            {block.sceneNote && <p className="ms-note">[그림 메모] {block.sceneNote}</p>}
            {block.paragraphs.map((t, i) => (
              <p key={i} className="ms-p">
                {t}
              </p>
            ))}
          </div>
        ))}
      </section>
    </>
  );
}
