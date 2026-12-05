import {
  BookOpen,
  Compass,
  Feather,
  Flower2,
  GraduationCap,
  Home,
  Mailbox,
  Moon,
  HelpCircle,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { LESSON_COUNT } from '../../data/curriculum';
import type { AIProviderMode, NavTab, ThemeId } from '../../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onOpenMobileModal: () => void;
  onOpenHelp: () => void;
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  authorName: string;
  provider: AIProviderMode;
  completedLessons: number;
  totalLessons: number;
  bookCount: number;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  sub: string;
  icon: typeof Home;
}[] = [
  { id: 'home', label: '아틀리에 홈', sub: '오늘의 영감과 성장', icon: Home },
  { id: 'academy', label: '동화 아카데미', sub: `작법 수업 ${LESSON_COUNT}강 · 글쓰기 연습장`, icon: GraduationCap },
  { id: 'studio', label: '동화 스튜디오', sub: 'AI와 글·그림 한 번에 만들기', icon: Sparkles },
  { id: 'workshop', label: '집필실', sub: '원고 쓰기 · 편집자 첨삭', icon: Feather },
  { id: 'world', label: '캐릭터·세계관 카드집', sub: '인물 카드 · 이야기 세계', icon: Users },
  { id: 'library', label: '내 서재', sub: '책 넘겨 보기 · 읽어 주기 · PDF', icon: BookOpen },
  { id: 'submissions', label: '투고 기록장', sub: '마감일 · 요강 · 결과', icon: Mailbox },
];

const PROVIDER_BADGE: Record<AIProviderMode, { label: string; className: string }> = {
  demo: {
    label: '체험판 (AI 연결 전)',
    className: 'bg-[#F0EDF6] text-[#675785] border-[#DDD5EB]',
  },
  gemini: {
    label: 'Gemini AI 연결됨',
    className: 'bg-[#EAF1EB] text-[#44634A] border-[#C9DEC9]',
  },
  openai: {
    label: 'OpenAI 연결됨',
    className: 'bg-[#F9EAE4] text-[#B35638] border-[#ECCAC0]',
  },
};

export function Sidebar({
  activeTab,
  onSelectTab,
  onOpenSettings,
  onOpenMobileModal,
  onOpenHelp,
  theme,
  onChangeTheme,
  authorName,
  provider,
  completedLessons,
  totalLessons,
  bookCount,
}: SidebarProps) {
  const badge = PROVIDER_BADGE[provider];

  return (
    <aside className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-[#E8DFD1] bg-[#FFFDF9]/95 backdrop-blur-sm min-h-screen sticky top-0 max-h-screen overflow-y-auto">
      {/* 브랜드 로고 */}
      <div className="px-6 pt-6 pb-5 border-b border-[#EFE7DA]">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-3 text-left group w-full"
        >
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#D97757] to-[#E5B85B] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#2F2822] font-serif-book">
              별숲 아틀리에
            </h1>
            <p className="text-xs text-[#6B5E52]">동화 작가를 위한 따뜻한 작업실</p>
          </div>
        </button>

        {/* 작가 미니 프로필 */}
        <div className="mt-4 rounded-xl bg-[#FAF6EE] border border-[#E8DFD1] px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#2F2822]">
              {authorName.trim().endsWith('작가')
                ? `${authorName.trim()}님`
                : `${authorName.trim()} 작가님`}
            </span>
            <span className="text-[#6B5E52]">작품 {bookCount}권</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[#E8DFD1] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D97757] to-[#6E8B74] transition-all duration-500"
              style={{
                width: `${totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0}%`,
              }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#6B5E52]">
            아카데미 {completedLessons}/{totalLessons}강 수료
          </p>
        </div>
      </div>

      {/* 네비게이션 */}
      <nav className="flex-1 px-3.5 py-4 space-y-1.5" aria-label="주 메뉴">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-left transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#F9EAE4] border border-[#ECCAC0] text-[#2F2822] shadow-xs'
                  : 'text-[#6B5E52] hover:bg-[#FAF6EE] hover:text-[#2F2822] border border-transparent'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#D97757] text-white'
                    : 'bg-[#F3ECE0] text-[#6B5E52]'
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className={`text-sm font-semibold truncate ${isActive ? 'text-[#2F2822]' : ''}`}>
                  {item.label}
                </div>
                <div className="text-[11px] text-[#8B7B6B] truncate">{item.sub}</div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* 하단 테마 전환 · AI 상태 · 설정 */}
      <div className="p-4 border-t border-[#EFE7DA] space-y-2.5 bg-[#FAF6EE]/60">
        {/* 3종 감성 테마 스위치 */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FFFDF9] border border-[#E8DFD1]">
          {(
            [
              { id: 'paper', label: '종이', icon: Sun },
              { id: 'blossom', label: '봄꽃', icon: Flower2 },
              { id: 'moonlight', label: '달빛', icon: Moon },
            ] as { id: ThemeId; label: string; icon: typeof Sun }[]
          ).map((item) => {
            const ThemeIcon = item.icon;
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTheme(item.id)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#D97757] text-white'
                    : 'text-[#6B5E52] hover:text-[#2F2822]'
                }`}
                aria-label={`${item.label} 테마로 전환`}
              >
                <ThemeIcon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div
          className={`text-xs px-3 py-2 rounded-lg border font-medium text-center ${badge.className}`}
        >
          {badge.label}
        </div>
        <button
          type="button"
          onClick={onOpenMobileModal}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#ECCAC0] bg-[#F9EAE4]/70 hover:bg-[#F9EAE4] text-sm font-semibold text-[#B35638] transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          <span>스마트폰 앱 · QR 연결</span>
        </button>
        <button
          type="button"
          onClick={onOpenHelp}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-sm font-medium text-[#2F2822] transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-[#6B5E52]" />
          <span>도움말 · 앱 설명서</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-sm font-medium text-[#2F2822] transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4 text-[#6B5E52]" />
          <span>AI 연결 및 작가 설정</span>
        </button>
        <a
          href="/v1/index.html"
          className="block text-center text-xs text-[#8B7B6B] hover:text-[#2F2822] underline py-1"
          title="2026년 12월 5일까지 쓰던 화면을 그대로 열어요. 작품은 같이 보여요."
        >
          이전 버전 화면 보기
        </a>
      </div>
    </aside>
  );
}
