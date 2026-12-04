import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  /** 창 너비 (기본 max-w-3xl) */
  widthClass?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** 새 창들이 함께 쓰는 틀 (제목줄 + 스크롤 본문 + 아래 단추 줄) */
export function ModalShell({
  title,
  subtitle,
  icon,
  onClose,
  widthClass = 'max-w-3xl',
  children,
  footer,
}: ModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2F2822]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${widthClass} bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[94dvh] flex flex-col`}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#EFE7DA] flex items-center justify-between gap-3 bg-[#FAF6EE]">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon}
            <div className="min-w-0">
              <h2 className="font-serif-book font-bold text-lg text-[#2F2822] leading-tight">{title}</h2>
              {subtitle && <p className="text-xs text-[#6B5E52] mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-black/5 text-[#6B5E52] cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>
        {footer && (
          <div className="px-5 sm:px-6 py-3 border-t border-[#EFE7DA] bg-[#FAF6EE] flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export const fieldClass =
  'w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2 text-sm text-[#2F2822] focus:outline-none focus:border-[#D97757]';

export const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer disabled:opacity-50';

export const secondaryBtn =
  'inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#FAF6EE] text-[#2F2822] text-xs font-semibold cursor-pointer disabled:opacity-50';
