import { useCallback, useEffect, useMemo, useState } from 'react';
import { AcademyView } from './components/academy/AcademyView';
import { PracticeBook, type PracticeIntent } from './components/academy/PracticeBook';
import { exerciseForLesson } from './data/practiceExercises';
import { AtelierHome } from './components/home/AtelierHome';
import { groupOfTab, MobileNav, SectionSwitch } from './components/layout/MobileNav';
import { BookTransferModal } from './components/library/BookTransferModal';
import { SubmissionLogView } from './components/submissions/SubmissionLogView';
import { Sidebar } from './components/layout/Sidebar';
import { LibraryView } from './components/library/LibraryView';
import {
  MobileAppModal,
  type BeforeInstallPromptEvent,
} from './components/mobile/MobileAppModal';
import { BookReaderModal } from './components/reader/BookReaderModal';
import {
  PrintBookView,
  type PrintLayoutMode,
} from './components/reader/PrintBookView';
import { SettingsModal } from './components/settings/SettingsModal';
import { HelpModal, hasSeenWelcome, WelcomeGuide } from './components/help/HelpModal';
import { InstantStudioView } from './components/studio/InstantStudioView';
import { WorkshopView } from './components/workshop/WorkshopView';
import { WorldBibleView } from './components/world/WorldBibleView';
import { useAtelierStore } from './store/useAtelierStore';
import { useCloudSync } from './store/useCloudSync';
import { withCatalogCharacters, withCatalogWorlds } from './data/cardCatalog';
import { isNativeApp } from './services/fileExport';
import { NATIVE_PRINT_HINT, PRINT_FAILED_MESSAGE, printCurrentPage } from './services/printService';
import type { NavTab, StoryBook, StudioSeedDraft, ThemeId } from './types';

const THEME_COLORS: Record<ThemeId, string> = {
  paper: '#FAF6EE',
  blossom: '#FDF6F7',
  moonlight: '#161925',
};

const THEME_ORDER: ThemeId[] = ['paper', 'blossom', 'moonlight'];

function resolveInitialTab(): NavTab {
  if (typeof window === 'undefined') return 'home';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (
    param === 'home' ||
    param === 'academy' ||
    param === 'studio' ||
    param === 'workshop' ||
    param === 'world' ||
    param === 'library' ||
    param === 'submissions'
  ) {
    return param;
  }
  return 'home';
}

export default function App() {
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3600);
  }, []);

  const store = useAtelierStore({ onStorageError: notify });
  // 서버 저장 (PC·휴대폰 같이 보기) — 켜져 있을 때만 맞춘다
  const cloud = useCloudSync(store, notify);
  // 내 카드 + 기본 도감 카드 (스튜디오·공방에서 함께 고르고 찾는다)
  const allCharacters = useMemo(() => withCatalogCharacters(store.characters), [store.characters]);
  const allWorlds = useMemo(() => withCatalogWorlds(store.worlds), [store.worlds]);

  const [activeTab, setActiveTabState] = useState<NavTab>(resolveInitialTab);
  // 휴대폰 '쓰기'·'서재' 묶음에서 마지막으로 본 화면
  const [lastTabInGroup, setLastTabInGroup] = useState<Record<string, NavTab>>({});
  const [transferOpen, setTransferOpen] = useState(false);

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    setLastTabInGroup((prev) => ({ ...prev, [groupOfTab(tab).id]: tab }));
    window.scrollTo({ top: 0 });
  }, []);
  const [selectedWorkshopBookId, setSelectedWorkshopBookId] = useState<
    string | null
  >(null);
  const [studioSeed, setStudioSeed] = useState<StudioSeedDraft | null>(null);
  const [readerBookId, setReaderBookId] = useState<string | null>(null);
  const [printBook, setPrintBook] = useState<StoryBook | null>(null);
  // 수업 탭: 강의 / 글쓰기 연습장
  const [academyMode, setAcademyMode] = useState<'lessons' | 'practice'>('lessons');
  const [practiceIntent, setPracticeIntent] = useState<PracticeIntent | null>(null);
  const [academyLessonId, setAcademyLessonId] = useState<string | undefined>(undefined);

  const openPractice = (intent: Omit<PracticeIntent, 'key'>) => {
    setPracticeIntent({ ...intent, key: Date.now() });
    setAcademyMode('practice');
    setActiveTab('academy');
  };
  const [printLayout, setPrintLayout] = useState<PrintLayoutMode>('spread');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !hasSeenWelcome());
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const theme = store.settings.theme ?? 'paper';
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_COLORS[theme]);
    }
  }, [store.settings.theme]);

  const handleCycleTheme = useCallback(() => {
    const idx = THEME_ORDER.indexOf(store.settings.theme ?? 'paper');
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    store.updateSettings({ theme: next });
    const label =
      next === 'blossom'
        ? '봄꽃 파스텔'
        : next === 'moonlight'
        ? '달빛 다크 서재'
        : '따뜻한 종이 서재';
    notify(`${label} 테마로 바꿨어요.`);
  }, [notify, store]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handlePromptInstall = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const result = await deferredInstallPrompt.userChoice;
    if (result.outcome === 'accepted') {
      notify('별숲 아틀리에 앱이 홈 화면에 설치되었어요!');
      setDeferredInstallPrompt(null);
    }
  }, [deferredInstallPrompt, notify]);

  const readerBook =
    store.books.find((b) => b.id === readerBookId) ?? null;

  const handleOpenBook = (book: StoryBook) => {
    setReaderBookId(book.id);
  };

  const handleEditInWorkshop = (bookId: string) => {
    setReaderBookId(null);
    setSelectedWorkshopBookId(bookId);
    setActiveTab('workshop');
  };

  const handleStartStudioWithSeed = (seed: StudioSeedDraft) => {
    setStudioSeed(seed);
    setActiveTab('studio');
  };

  const handlePreparePrint = (book: StoryBook, layout: PrintLayoutMode) => {
    setPrintBook(book);
    setPrintLayout(layout);
    if (isNativeApp()) notify(NATIVE_PRINT_HINT);
    window.setTimeout(() => {
      printCurrentPage(`${book.title || '별숲 동화책'}`).catch(() => notify(PRINT_FAILED_MESSAGE));
    }, 180);
  };

  if (!store.isLoaded) {
    return (
      <div className="min-h-screen paper-texture flex items-center justify-center p-6">
        <div className="atelier-card rounded-3xl px-8 py-6 text-center space-y-2">
          <p className="font-serif-book font-bold text-xl text-[#2F2822]">
            별숲 아틀리에 문을 여는 중...
          </p>
          <p className="text-xs text-[#6B5E52]">
            따뜻한 종이와 수채화 물감을 준비하고 있어요.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="no-print min-h-screen paper-texture flex flex-col lg:flex-row">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenMobileModal={() => setMobileModalOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          theme={store.settings.theme}
          onChangeTheme={(theme) => store.updateSettings({ theme })}
          authorName={store.settings.authorName}
          provider={store.settings.provider}
          completedLessons={store.completedLessonCount}
          totalLessons={store.totalLessonCount}
          bookCount={store.books.length}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <MobileNav
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            lastTabInGroup={lastTabInGroup}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenMobileModal={() => setMobileModalOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            theme={store.settings.theme}
            onCycleTheme={handleCycleTheme}
            provider={store.settings.provider}
          />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-7 py-6 sm:py-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10">
            {store.loadError && (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-[#E8B4A0] bg-[#FDF1EC] px-4 py-3 text-sm text-[#7A3B22]"
              >
                {store.loadError}
              </div>
            )}

            <SectionSwitch activeTab={activeTab} onSelectTab={setActiveTab} />

            {activeTab === 'home' && (
              <AtelierHome
                authorName={store.settings.authorName}
                books={store.books}
                badges={store.badges}
                completedLessonCount={store.completedLessonCount}
                totalLessonCount={store.totalLessonCount}
                characterCount={store.characters.length}
                worldCount={store.worlds.length}
                onNavigate={setActiveTab}
                onStartStudioWithSeed={handleStartStudioWithSeed}
                onOpenBook={handleOpenBook}
                onEditBook={handleEditInWorkshop}
                lessonProgress={store.lessonProgress}
                daily={store.extras.daily}
                onAddDaily={store.addDailyEntry}
                onRemoveDaily={store.removeDailyEntry}
                onNotify={notify}
                onPolishDaily={(text) => openPractice({ exerciseId: 'free', text })}
              />
            )}

            {activeTab === 'academy' && (
              <div
                className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-1.5 max-w-md"
                role="tablist"
                aria-label="수업 화면 고르기"
              >
                {(
                  [
                    ['lessons', '강의 (19강)'],
                    ['practice', '글쓰기 연습장'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={academyMode === id}
                    onClick={() => setAcademyMode(id)}
                    className={`min-h-11 rounded-xl text-sm font-bold cursor-pointer ${
                      academyMode === id ? 'bg-[#2F2822] text-white' : 'text-[#6B5E52]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'academy' && academyMode === 'practice' && (
              <PracticeBook
                pieces={store.extras.practice}
                settings={store.settings}
                intent={practiceIntent}
                onIntentHandled={() => setPracticeIntent(null)}
                onUpsert={store.upsertPractice}
                onSaveBook={store.upsertBook}
                onOpenInWorkshop={handleEditInWorkshop}
                onOpenLesson={(lessonId) => {
                  setAcademyLessonId(lessonId);
                  setAcademyMode('lessons');
                }}
                onNotify={notify}
              />
            )}

            {activeTab === 'academy' && academyMode === 'lessons' && (
              <AcademyView
                key={academyLessonId ?? 'first'}
                initialLessonId={academyLessonId}
                onPracticeLesson={(lessonId, text) =>
                  openPractice({
                    exerciseId: exerciseForLesson(lessonId)?.id ?? 'free',
                    text: exerciseForLesson(lessonId) ? '' : text,
                  })
                }
                lessonProgress={store.lessonProgress}
                settings={store.settings}
                onSaveLessonWork={store.saveLessonWork}
                onStartStudioWithSeed={handleStartStudioWithSeed}
                onNotify={notify}
                lessonNotes={store.extras.lessonNotes}
                graduation={store.extras.graduation}
                books={store.books}
                onUpdateLessonNote={store.updateLessonNote}
                onUpdateGraduation={store.updateGraduation}
                onSaveBook={store.upsertBook}
                onOpenInWorkshop={handleEditInWorkshop}
              />
            )}

            {activeTab === 'studio' && (
              <InstantStudioView
                settings={store.settings}
                books={store.books}
                characters={allCharacters}
                worlds={allWorlds}
                seedDraft={studioSeed}
                onConsumeSeed={() => setStudioSeed(null)}
                onSaveBook={store.upsertBook}
                onOpenBook={handleOpenBook}
                onOpenInWorkshop={handleEditInWorkshop}
                onNotify={notify}
              />
            )}

            {activeTab === 'workshop' && (
              <WorkshopView
                books={store.books}
                characters={allCharacters}
                worlds={allWorlds}
                selectedBookId={selectedWorkshopBookId}
                settings={store.settings}
                onSelectBookId={setSelectedWorkshopBookId}
                onSaveBook={store.upsertBook}
                onOpenBook={handleOpenBook}
                onNotify={notify}
                onNavigate={setActiveTab}
                onPrintBook={(b) => handlePreparePrint(b, 'spread')}
              />
            )}

            {activeTab === 'world' && (
              <WorldBibleView
                characters={store.characters}
                worlds={store.worlds}
                settings={store.settings}
                onSaveCharacter={store.upsertCharacter}
                onDeleteCharacter={store.removeCharacter}
                onSaveWorld={store.upsertWorld}
                onDeleteWorld={store.removeWorld}
                onStartStudioWithSeed={handleStartStudioWithSeed}
                onNotify={notify}
              />
            )}

            {activeTab === 'library' && (
              <LibraryView
                books={store.books}
                onOpenBook={handleOpenBook}
                onEditBook={handleEditInWorkshop}
                onDuplicateBook={store.duplicateBook}
                onDeleteBook={store.removeBook}
                onStartStudioWithSeed={handleStartStudioWithSeed}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenTransfer={() => setTransferOpen(true)}
                onNotify={notify}
              />
            )}

            {activeTab === 'submissions' && (
              <SubmissionLogView
                records={store.extras.submissions}
                books={store.books}
                onSave={store.upsertSubmission}
                onDelete={store.removeSubmission}
                onNotify={notify}
              />
            )}
          </main>
        </div>

        {/* 그림책 뷰어 & 동화구연 모달 */}
        {readerBook && (
          <BookReaderModal
            book={readerBook}
            initialRate={store.settings.ttsRate}
            initialPreset={store.settings.ttsVoicePreset}
            onClose={() => setReaderBookId(null)}
            onEditInWorkshop={handleEditInWorkshop}
            onPreparePrint={(layout) => handlePreparePrint(readerBook, layout)}
          />
        )}

        {/* 다른 기기에서 원고 받기 */}
        {transferOpen && (
          <BookTransferModal
            books={store.books}
            onImportBook={store.upsertBook}
            onClose={() => setTransferOpen(false)}
            onNotify={notify}
          />
        )}

        {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
        {welcomeOpen && store.isLoaded && (
          <WelcomeGuide onClose={() => setWelcomeOpen(false)} onOpenHelp={() => setHelpOpen(true)} />
        )}

        {/* 설정 모달 */}
        {settingsOpen && (
          <SettingsModal
            settings={store.settings}
            onUpdateSettings={store.updateSettings}
            onExportBackup={store.exportBackup}
            onImportBackup={store.importBackup}
            onResetSamples={store.resetSampleData}
            onClose={() => setSettingsOpen(false)}
            onNotify={notify}
            cloud={cloud}
          />
        )}

        {/* 스마트폰 앱 설치 & QR 모달 */}
        {mobileModalOpen && (
          <MobileAppModal
            deferredPrompt={deferredInstallPrompt}
            onPromptInstall={handlePromptInstall}
            onClose={() => setMobileModalOpen(false)}
            onNotify={notify}
          />
        )}

        {/* 토스트 알림 */}
        {toast && (
          <div
            role="status"
            className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm rounded-2xl bg-[#2F2822] text-[#FFFDF9] px-4 py-3 text-xs sm:text-sm font-medium shadow-xl border border-[#4D4238]"
          >
            {toast}
          </div>
        )}
      </div>

      {/* 인쇄용 PDF 동화책 전용 루트 */}
      <PrintBookView book={printBook} layoutMode={printLayout} />
    </>
  );
}
