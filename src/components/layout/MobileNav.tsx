import {
  BookOpen,
  Feather,
  Flower2,
  GraduationCap,
  Home,
  Moon,
  HelpCircle,
  Settings,
  Smartphone,
  Sun,
} from 'lucide-react';
import type { AIProviderMode, NavTab, ThemeId } from '../../types';

interface MobileNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  /** 묶음 안에서 마지막으로 본 화면 (쓰기 → 집필실/스튜디오/카드집) */
  lastTabInGroup: Record<string, NavTab>;
  onOpenSettings: () => void;
  onOpenMobileModal: () => void;
  onOpenHelp: () => void;
  theme: ThemeId;
  onCycleTheme: () => void;
  provider: AIProviderMode;
}

/** 휴대폰 아래 메뉴 4칸. '쓰기'와 '서재'는 안에서 다시 고른다 (SectionSwitch) */
export const MOBILE_GROUPS: {
  id: string;
  label: string;
  icon: typeof Home;
  tabs: { id: NavTab; label: string }[];
}[] = [
  { id: 'home', label: '홈', icon: Home, tabs: [{ id: 'home', label: '홈' }] },
  { id: 'academy', label: '수업', icon: GraduationCap, tabs: [{ id: 'academy', label: '수업' }] },
  {
    id: 'write',
    label: '쓰기',
    icon: Feather,
    tabs: [
      { id: 'workshop', label: '집필실' },
      { id: 'studio', label: 'AI 스튜디오' },
      { id: 'world', label: '인물·세계 카드' },
    ],
  },
  {
    id: 'shelf',
    label: '서재',
    icon: BookOpen,
    tabs: [
      { id: 'library', label: '내 서재' },
      { id: 'submissions', label: '투고 기록장' },
    ],
  },
];

export function groupOfTab(tab: NavTab) {
  return MOBILE_GROUPS.find((g) => g.tabs.some((t) => t.id === tab)) ?? MOBILE_GROUPS[0];
}

/** 휴대폰에서 '쓰기'·'서재' 안의 화면을 고르는 줄 */
export function SectionSwitch({
  activeTab,
  onSelectTab,
}: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}) {
  const group = groupOfTab(activeTab);
  if (group.tabs.length < 2) return null;
  return (
    <div
      className="lg:hidden mb-5 grid gap-1.5 rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-1.5"
      style={{ gridTemplateColumns: `repeat(${group.tabs.length}, minmax(0, 1fr))` }}
      role="tablist"
      aria-label={`${group.label} 화면 고르기`}
    >
      {group.tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={activeTab === t.id}
          onClick={() => onSelectTab(t.id)}
          className={`min-h-11 rounded-xl text-xs font-bold cursor-pointer ${
            activeTab === t.id ? 'bg-[#2F2822] text-white' : 'text-[#6B5E52]'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function MobileNav({
  activeTab,
  onSelectTab,
  lastTabInGroup,
  onOpenSettings,
  onOpenMobileModal,
  onOpenHelp,
  theme,
  onCycleTheme,
  provider,
}: MobileNavProps) {
  const activeGroup = groupOfTab(activeTab);
  const ThemeIcon =
    theme === 'blossom' ? Flower2 : theme === 'moonlight' ? Moon : Sun;
  const themeLabel =
    theme === 'blossom' ? '봄꽃' : theme === 'moonlight' ? '달빛' : '종이';

  return (
    <>
      {/* 모바일 상단 바 */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#E8DFD1] px-3 pb-3 safe-top flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2 min-w-0"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#D97757] to-[#E5B85B] text-white flex items-center justify-center text-sm font-bold">
            별
          </span>
          <span className="hidden min-[400px]:inline font-serif-book font-bold text-lg text-[#2F2822] whitespace-nowrap">
            별숲 아틀리에
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {provider === 'demo' ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center min-h-11 text-xs px-2.5 whitespace-nowrap rounded-full bg-[#FCF4DF] border border-[#EED9A1] text-[#8A6719] font-semibold"
              title="지금은 체험판이에요. 눌러서 AI를 연결하세요."
            >
              체험판
            </button>
          ) : (
            <span className="hidden sm:inline-block text-xs px-2 py-1 rounded-full bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]">
              {provider === 'gemini' ? 'Gemini' : 'OpenAI'}
            </span>
          )}
          <button
            type="button"
            onClick={onCycleTheme}
            className="inline-flex items-center justify-center gap-1 min-h-11 min-w-11 px-2 rounded-lg border border-[#E8DFD1] bg-[#FAF6EE] text-[#2F2822] text-xs font-semibold"
            aria-label={`테마 전환 (현재: ${themeLabel})`}
            title={`테마 전환 (현재: ${themeLabel})`}
          >
            <ThemeIcon className="w-3.5 h-3.5 text-[#D97757]" />
            <span className="hidden min-[400px]:inline">{themeLabel}</span>
          </button>
          <button
            type="button"
            onClick={onOpenMobileModal}
            className="inline-flex items-center justify-center gap-1 min-h-11 min-w-11 px-2 rounded-lg border border-[#ECCAC0] bg-[#F9EAE4]/80 text-[#B35638] text-xs font-semibold"
            aria-label="스마트폰 앱 설치"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden min-[400px]:inline">앱</span>
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-lg border border-[#E8DFD1] bg-[#FAF6EE] text-[#2F2822]"
            aria-label="도움말 · 앱 설명서"
            title="도움말 · 앱 설명서"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-lg border border-[#E8DFD1] bg-[#FAF6EE] text-[#2F2822]"
            aria-label="설정 열기"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* 모바일 하단 탭 바 */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#E8DFD1] grid grid-cols-4 px-1 pt-1.5 safe-bottom"
        aria-label="모바일 메뉴"
      >
        {MOBILE_GROUPS.map((tab) => {
          const Icon = tab.icon;
          const active = activeGroup.id === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(lastTabInGroup[tab.id] ?? tab.tabs[0].id)}
              className={`flex flex-col items-center justify-center min-h-[52px] rounded-lg text-xs whitespace-nowrap ${
                active ? 'text-[#B35638] font-bold' : 'text-[#6B5E52]'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
