import { useCallback, useEffect, useMemo, useState } from 'react';
import { CURRICULUM_LESSONS } from '../data/curriculum';
import { SAMPLE_BOOKS, SAMPLE_CHARACTERS, SAMPLE_WORLDS } from '../data/sampleData';
import {
  DEFAULT_SETTINGS,
  deleteBook as dbDeleteBook,
  deleteCharacter as dbDeleteCharacter,
  deleteWorld as dbDeleteWorld,
  exportAllDataAsJson,
  loadAtelierCollections,
  loadSettings,
  parseImportedJson,
  saveBook as dbSaveBook,
  saveCharacter as dbSaveCharacter,
  saveLessonProgress as dbSaveLessonProgress,
  saveSettings,
  saveWorld as dbSaveWorld,
  syncAtelierCollections,
} from '../services/storage';
import type {
  AtelierState,
  AuthorBadge,
  AuthorSettings,
  CharacterCard,
  LessonProgress,
  StoryBook,
  WorldCard,
} from '../types';

export function useAtelierStore() {
  const [books, setBooks] = useState<StoryBook[]>([]);
  const [characters, setCharacters] = useState<CharacterCard[]>([]);
  const [worlds, setWorlds] = useState<WorldCard[]>([]);
  const [lessonProgress, setLessonProgress] = useState<Record<string, LessonProgress>>({});
  const [settings, setSettings] = useState<AuthorSettings>(() => loadSettings());
  const [isLoaded, setIsLoaded] = useState(false);

  // 초기 로드 및 최초 실행 시 샘플 데이터 시딩
  useEffect(() => {
    let active = true;
    (async () => {
      const loaded = await loadAtelierCollections();
      if (!active) return;

      const needsSeed =
        loaded.books.length === 0 &&
        loaded.characters.length === 0 &&
        loaded.worlds.length === 0;

      if (needsSeed) {
        const seeded: Omit<AtelierState, 'settings'> = {
          books: SAMPLE_BOOKS,
          characters: SAMPLE_CHARACTERS,
          worlds: SAMPLE_WORLDS,
          lessonProgress: {},
        };
        await syncAtelierCollections(seeded);
        if (!active) return;
        setBooks(SAMPLE_BOOKS);
        setCharacters(SAMPLE_CHARACTERS);
        setWorlds(SAMPLE_WORLDS);
        setLessonProgress({});
      } else {
        setBooks(loaded.books);
        setCharacters(loaded.characters);
        setWorlds(loaded.worlds);
        setLessonProgress(loaded.lessonProgress);
      }
      setIsLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<AuthorSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const upsertBook = useCallback(async (book: StoryBook) => {
    const updated: StoryBook = {
      ...book,
      updatedAt: new Date().toISOString(),
    };
    setBooks((prev) => {
      const exists = prev.some((b) => b.id === updated.id);
      if (exists) {
        return prev.map((b) => (b.id === updated.id ? updated : b));
      }
      return [updated, ...prev];
    });
    await dbSaveBook(updated);
    return updated;
  }, []);

  const removeBook = useCallback(async (id: string) => {
    setBooks((prev) => prev.filter((b) => b.id !== id));
    await dbDeleteBook(id);
  }, []);

  const duplicateBook = useCallback(
    async (book: StoryBook) => {
      const now = new Date().toISOString();
      const copy: StoryBook = {
        ...book,
        id: `book-${Date.now()}`,
        title: `${book.title} (사본)`,
        isSample: false,
        pages: book.pages.map((p, idx) => ({
          ...p,
          id: `page-${Date.now()}-${idx + 1}`,
        })),
        createdAt: now,
        updatedAt: now,
      };
      await upsertBook(copy);
      return copy;
    },
    [upsertBook]
  );

  const upsertCharacter = useCallback(async (character: CharacterCard) => {
    setCharacters((prev) => {
      const exists = prev.some((c) => c.id === character.id);
      if (exists) {
        return prev.map((c) => (c.id === character.id ? character : c));
      }
      return [character, ...prev];
    });
    await dbSaveCharacter(character);
  }, []);

  const removeCharacter = useCallback(async (id: string) => {
    setCharacters((prev) => prev.filter((c) => c.id !== id));
    await dbDeleteCharacter(id);
  }, []);

  const upsertWorld = useCallback(async (world: WorldCard) => {
    setWorlds((prev) => {
      const exists = prev.some((w) => w.id === world.id);
      if (exists) {
        return prev.map((w) => (w.id === world.id ? world : w));
      }
      return [world, ...prev];
    });
    await dbSaveWorld(world);
  }, []);

  const removeWorld = useCallback(async (id: string) => {
    setWorlds((prev) => prev.filter((w) => w.id !== id));
    await dbDeleteWorld(id);
  }, []);

  const saveLessonWork = useCallback(
    async (
      lessonId: string,
      patch: Partial<Omit<LessonProgress, 'lessonId'>>
    ) => {
      setLessonProgress((prev) => {
        const current: LessonProgress = prev[lessonId] ?? {
          lessonId,
          completed: false,
          practiceText: '',
          updatedAt: new Date().toISOString(),
        };
        const nextItem: LessonProgress = {
          ...current,
          ...patch,
          lessonId,
          updatedAt: new Date().toISOString(),
        };
        void dbSaveLessonProgress(nextItem);
        return {
          ...prev,
          [lessonId]: nextItem,
        };
      });
    },
    []
  );

  const exportBackup = useCallback(() => {
    return exportAllDataAsJson({
      books,
      characters,
      worlds,
      lessonProgress,
      settings,
    });
  }, [books, characters, worlds, lessonProgress, settings]);

  const importBackup = useCallback(async (jsonText: string) => {
    const parsed = parseImportedJson(jsonText);
    await syncAtelierCollections({
      books: parsed.books,
      characters: parsed.characters,
      worlds: parsed.worlds,
      lessonProgress: parsed.lessonProgress,
    });
    saveSettings(parsed.settings);
    setBooks(parsed.books);
    setCharacters(parsed.characters);
    setWorlds(parsed.worlds);
    setLessonProgress(parsed.lessonProgress);
    setSettings(parsed.settings);
  }, []);

  const resetSampleData = useCallback(async () => {
    const seeded: Omit<AtelierState, 'settings'> = {
      books: SAMPLE_BOOKS,
      characters: SAMPLE_CHARACTERS,
      worlds: SAMPLE_WORLDS,
      lessonProgress: {},
    };
    await syncAtelierCollections(seeded);
    setBooks(SAMPLE_BOOKS);
    setCharacters(SAMPLE_CHARACTERS);
    setWorlds(SAMPLE_WORLDS);
    setLessonProgress({});
  }, []);

  const completedLessonCount = useMemo(
    () => Object.values(lessonProgress).filter((p) => p.completed).length,
    [lessonProgress]
  );

  const userBookCount = useMemo(
    () => books.filter((b) => !b.isSample).length,
    [books]
  );

  const badges = useMemo<AuthorBadge[]>(() => {
    const hasPractice = Object.values(lessonProgress).some(
      (p) => p.practiceText.trim().length >= 10
    );
    const hasIllustratedUserBook = books.some(
      (b) => !b.isSample && b.pages.some((p) => Boolean(p.imageUrl))
    );
    const hasCustomCharacter = characters.length > SAMPLE_CHARACTERS.length;
    const hasSeries = books.some((b) => Boolean(b.seriesName) && !b.isSample);

    return [
      {
        id: 'first-seed',
        title: '첫 글감 씨앗',
        description: '아카데미 첫 강의를 수료하거나 실습 글을 남겼어요',
        earned: completedLessonCount >= 1 || hasPractice,
        icon: '🌱',
      },
      {
        id: 'first-book',
        title: '첫 동화책 탄생',
        description: '나만의 창작 동화책을 첫 권 완성했어요',
        earned: userBookCount >= 1,
        icon: '📖',
      },
      {
        id: 'picture-magician',
        title: '그림 마법사',
        description: '내 동화에 직접 삽화를 넣어 그림책을 만들었어요',
        earned: hasIllustratedUserBook,
        icon: '🎨',
      },
      {
        id: 'world-builder',
        title: '세계관 창조자',
        description: '나만의 캐릭터 카드를 새롭게 만들었어요',
        earned: hasCustomCharacter,
        icon: '🦊',
      },
      {
        id: 'series-author',
        title: '시리즈 작가',
        description: '시리즈로 이어지는 두 번째 이야기를 피워냈어요',
        earned: hasSeries,
        icon: '✨',
      },
      {
        id: 'master-graduate',
        title: '별숲 아카데미 수료',
        description: '12강의 모든 동화 작법 수업을 마쳤어요',
        earned: completedLessonCount >= CURRICULUM_LESSONS.length,
        icon: '🏆',
      },
    ];
  }, [books, characters.length, completedLessonCount, lessonProgress, userBookCount]);

  return {
    isLoaded,
    books,
    characters,
    worlds,
    lessonProgress,
    settings: settings ?? DEFAULT_SETTINGS,
    completedLessonCount,
    totalLessonCount: CURRICULUM_LESSONS.length,
    userBookCount,
    badges,
    updateSettings,
    upsertBook,
    removeBook,
    duplicateBook,
    upsertCharacter,
    removeCharacter,
    upsertWorld,
    removeWorld,
    saveLessonWork,
    exportBackup,
    importBackup,
    resetSampleData,
  };
}
