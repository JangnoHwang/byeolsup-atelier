import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { USER_GUIDE, WELCOME_CARDS } from '../../data/userGuide';
import { ModalShell, primaryBtn, secondaryBtn } from '../common/ModalShell';

const SEEN_KEY = 'byeolsup-guide-seen';

export function hasSeenWelcome(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

function markWelcomeSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* 무시 */
  }
}

/** 앱 설명서 — 왼쪽(휴대폰은 위쪽)에서 주제를 고르고 읽는다 */
export function HelpModal({ onClose, initialId }: { onClose: () => void; initialId?: string }) {
  const [id, setId] = useState(initialId ?? USER_GUIDE[0].id);
  const section = USER_GUIDE.find((s) => s.id === id) ?? USER_GUIDE[0];

  return (
    <ModalShell
      title="도움말 · 앱 설명서"
      subtitle="궁금한 주제를 골라 보세요. 단추 이름은 화면에 보이는 그대로 적었어요."
      icon={<HelpCircle className="w-5 h-5 text-[#D97757]" />}
      onClose={onClose}
      widthClass="max-w-4xl"
      footer={
        <button type="button" className={primaryBtn} onClick={onClose}>
          닫기
        </button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4">
        <nav aria-label="도움말 주제">
          {/* 휴대폰: 가로로 넘기는 줄, PC: 세로 목록 */}
          <ul className="flex md:flex-col gap-1.5 overflow-x-auto whitespace-nowrap md:whitespace-normal pb-1">
            {USER_GUIDE.map((s) => (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setId(s.id)}
                  aria-current={s.id === id ? 'true' : undefined}
                  className={`w-full min-h-11 px-3 rounded-xl text-left text-sm font-semibold cursor-pointer ${
                    s.id === id ? 'bg-[#F9EAE4] text-[#B35638]' : 'text-[#2F2822] hover:bg-[#FAF6EE]'
                  }`}
                >
                  {s.title}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <article className="space-y-4">
          <header className="space-y-1">
            <h3 className="font-serif-book text-xl font-bold text-[#2F2822]">{section.title}</h3>
            <p className="text-base text-[#2F2822] leading-relaxed">{section.summary}</p>
          </header>
          {section.steps && (
            <ol className="space-y-2">
              {section.steps.map((step, i) => (
                <li key={i} className="flex gap-3 rounded-xl bg-[#FAF6EE] p-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-[#F9EAE4] text-[#B35638] text-xs font-bold inline-flex items-center justify-center">
                    {i + 1}
                  </span>
                  <span className="text-sm text-[#2F2822] leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          )}
          {section.tips && (
            <div className="rounded-xl bg-[#EAF1EB] p-3 space-y-1">
              <span className="text-xs font-bold text-[#3C5B42]">알아 두면 좋아요</span>
              <ul className="space-y-1">
                {section.tips.map((t, i) => (
                  <li key={i} className="text-sm text-[#2F2822] leading-relaxed">
                    • {t}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      </div>
    </ModalShell>
  );
}

/** 처음 열었을 때 한 번만 보여 주는 안내 네 장 */
export function WelcomeGuide({ onClose, onOpenHelp }: { onClose: () => void; onOpenHelp: () => void }) {
  const [i, setI] = useState(0);
  const card = WELCOME_CARDS[i];
  const last = i === WELCOME_CARDS.length - 1;
  const close = () => {
    markWelcomeSeen();
    onClose();
  };

  return (
    <ModalShell
      title="별숲 아틀리에에 오신 걸 환영해요"
      subtitle={`처음 쓰는 분을 위한 안내 ${i + 1} / ${WELCOME_CARDS.length}`}
      icon={<HelpCircle className="w-5 h-5 text-[#D97757]" />}
      onClose={close}
      widthClass="max-w-lg"
      footer={
        <>
          <button type="button" className={secondaryBtn} onClick={close}>
            건너뛰기
          </button>
          {last ? (
            <>
              <button
                type="button"
                className={secondaryBtn}
                onClick={() => {
                  close();
                  onOpenHelp();
                }}
              >
                설명서 자세히 보기
              </button>
              <button type="button" className={primaryBtn} onClick={close}>
                시작하기
              </button>
            </>
          ) : (
            <button type="button" className={primaryBtn} onClick={() => setI((v) => v + 1)}>
              다음
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4 py-2">
        <div className="flex gap-1.5" aria-hidden="true">
          {WELCOME_CARDS.map((_, n) => (
            <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= i ? 'bg-[#D97757]' : 'bg-[#EFE7DA]'}`} />
          ))}
        </div>
        <h3 className="font-serif-book text-2xl font-bold text-[#2F2822]">{card.title}</h3>
        <p className="text-base text-[#2F2822] leading-relaxed">{card.body}</p>
      </div>
    </ModalShell>
  );
}
