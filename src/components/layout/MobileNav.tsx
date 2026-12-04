import {
  BookOpen,
  Feather,
  Flower2,
  GraduationCap,
  Home,
  Moon,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import type { AIProviderMode, NavTab, ThemeId } from '../../types';

interface MobileNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onOpenMobileModal: () => void;
  theme: ThemeId;
  onCycleTheme: () => void;
  provider: AIProviderMode;
}

const MOBILE_TABS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'academy', label: '수업', icon: GraduationCap },
  { id: 'studio', label: '스튜디오', icon: Sparkles },
  { id: 'workshop', label: '집필실', icon: Feather },
  { id: 'world', label: '카드집', icon: Users },
  { id: 'library', label: '내 서재', icon: BookOpen },
];

export function MobileNav({
  activeTab,
  onSelectTab,
  onOpenSettings,
  onOpenMobileModal,
  theme,
  onCycleTheme,
  provider,
}: MobileNavProps) {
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
          <span className="font-serif-book font-bold text-base min-[400px]:text-lg text-[#2F2822] whitespace-nowrap">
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
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#E8DFD1] grid grid-cols-6 px-1 pt-1.5 safe-bottom"
        aria-label="모바일 메뉴"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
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
