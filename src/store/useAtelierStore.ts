import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  mergeImportedSettings,
  parseImportedJson,
  STORAGE_READ_FAILED_MESSAGE,
  STORAGE_WRITE_FAILED_MESSAGE,
  StorageError,
  saveBook as dbSaveBook,
  saveCharacter as dbSaveCharacter,
  saveLessonProgress as dbSaveLessonProgress,
  saveSettings,
  saveWorld as dbSaveWorld,
  syncAtelierCollections,
} from '../services/storage';
import {
  countWritingDaysThisWeek,
  EMPTY_EXTRAS,
  loadExtras,
  saveAllExtras,
  saveDaily,
  saveGraduation,
  saveLessonNotes,
  saveSubmissions,
  WEEKLY_GOAL_DAYS,
} from '../services/extraStorage';
import type {
  AtelierState,
  AuthorBadge,
  AuthorSettings,
  CharacterCard,
  DailyEntry,
  GraduationNote,
  LessonNote,
  LessonProgress,
  StoryBook,
  SubmissionRecord,
  WorldCard,
  WritingExtras,
} from '../types';

interface AtelierStoreOptions {
  /** 저장·읽기 실패를 사용자에게 알릴 함수 (App 의 토스트) */
  onStorageError?: (message: string) => void;
}

export function useAtelierStore(options: AtelierStoreOptions = {}) {
  const [books, setBooks] = useState<StoryBook[]>([]);
  const [characters, setCharacters] = useState<CharacterCard[]>([]);
  const [worlds, setWorlds] = useState<WorldCard[]>([]);
  const [lessonProgress, setLessonProgress] = useState<Record<string, LessonProgress>>({});
  const [settings, setSettings] = useState<AuthorSettings>(() => loadSettings());
  const [extras, setExtras] = useState<WritingExtras>(() => loadExtras());
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const onStorageErrorRef = useRef(options.onStorageError);
  onStorageErrorRef.current = options.onStorageError;

  /** 저장 실패를 알리고, 호출한 쪽의 '저장했어요' 안내가 뜨지 않도록 다시 던진다 */
  const reportWriteError = useCallback((error: unknown): StorageError => {
    console.warn('[store] 저장 실패:', error);
    const storageError =
      error instanceof StorageError ? error : new StorageError(STORAGE_WRITE_FAILED_MESSAGE, error);
    onStorageErrorRef.current?.(storageError.message);
    return storageError;
  }, []);

  // 초기 로드 및 최초 실행 시 샘플 데이터 시딩
  useEffect(() => {
    let active = true;
    (async () => {
      let loaded: Omit<AtelierState, 'settings'>;
      try {
        loaded = await loadAtelierCollections();
      } catch (error) {
        // 읽기 '오류'는 빈 DB 가 아니다 → 샘플로 덮어쓰지 않는다
        console.warn('[store] 작품 읽기 실패:', error);
        if (!active) return;
        const message =
          error instanceof StorageError ? error.message : STORAGE_READ_FAILED_MESSAGE;
        setLoadError(message);
        setIsLoaded(true);
        onStorageErrorRef.current?.(message);
        return;
      }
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
        try {
          await syncAtelierCollections(seeded);
        } catch (error) {
          reportWriteError(error);
        }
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
  }, [reportWriteError]);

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
    try {
      await dbSaveBook(updated);
    } catch (error) {
      throw reportWriteError(error);
    }
    return updated;
  }, [reportWriteError]);

  const removeBook = useCallback(async (id: string) => {
    setBooks((prev) => prev.filter((b) => b.id !== id));
    try {
      await dbDeleteBook(id);
    } catch (error) {
      throw reportWriteError(error);
    }
  }, [reportWriteError]);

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
    try {
      await dbSaveCharacter(character);
    } catch (error) {
      throw reportWriteError(error);
    }
  }, [reportWriteError]);

  const removeCharacter = useCallback(async (id: string) => {
    setCharacters((prev) => prev.filter((c) => c.id !== id));
    try {
      await dbDeleteCharacter(id);
    } catch (error) {
      throw reportWriteError(error);
    }
  }, [reportWriteError]);

  const upsertWorld = useCallback(async (world: WorldCard) => {
    setWorlds((prev) => {
      const exists = prev.some((w) => w.id === world.id);
      if (exists) {
        return prev.map((w) => (w.id === world.id ? world : w));
      }
      return [world, ...prev];
    });
    try {
      await dbSaveWorld(world);
    } catch (error) {
      throw reportWriteError(error);
    }
  }, [reportWriteError]);

  const removeWorld = useCallback(async (id: string) => {
    setWorlds((prev) => prev.filter((w) => w.id !== id));
    try {
      await dbDeleteWorld(id);
    } catch (error) {
      throw reportWriteError(error);
    }
  }, [reportWriteError]);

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
        dbSaveLessonProgress(nextItem).catch((error: unknown) => {
          reportWriteError(error);
        });
        return {
          ...prev,
          [lessonId]: nextItem,
        };
      });
    },
    [reportWriteError]
  );

  /** 새 쓰기 기록 저장 (localStorage). 실패하면 알린다 */
  const persistExtra = useCallback(
    (save: () => void) => {
      try {
        save();
      } catch (error) {
        reportWriteError(error);
      }
    },
    [reportWriteError]
  );

  const updateLessonNote = useCallback(
    (lessonId: string, updater: (prev: LessonNote) => LessonNote) => {
      setExtras((prev) => {
        const current = prev.lessonNotes[lessonId] ?? { checks: [], revisions: [] };
        const lessonNotes = { ...prev.lessonNotes, [lessonId]: updater(current) };
        persistExtra(() => saveLessonNotes(lessonNotes));
        return { ...prev, lessonNotes };
      });
    },
    [persistExtra]
  );

  const updateGraduation = useCallback(
    (updater: (prev: GraduationNote) => GraduationNote) => {
      setExtras((prev) => {
        const graduation = updater(prev.graduation);
        persistExtra(() => saveGraduation(graduation));
        return { ...prev, graduation };
      });
    },
    [persistExtra]
  );

  const addDailyEntry = useCallback(
    (entry: DailyEntry) => {
      setExtras((prev) => {
        const daily = [entry, ...prev.daily].slice(0, 400);
        persistExtra(() => saveDaily(daily));
        return { ...prev, daily };
      });
    },
    [persistExtra]
  );

  const removeDailyEntry = useCallback(
    (id: string) => {
      setExtras((prev) => {
        const daily = prev.daily.filter((d) => d.id !== id);
        persistExtra(() => saveDaily(daily));
        return { ...prev, daily };
      });
    },
    [persistExtra]
  );

  const upsertSubmission = useCallback(
    (record: SubmissionRecord) => {
      setExtras((prev) => {
        const next = { ...record, updatedAt: new Date().toISOString() };
        const exists = prev.submissions.some((r) => r.id === record.id);
        const submissions = exists
          ? prev.submissions.map((r) => (r.id === record.id ? next : r))
          : [next, ...prev.submissions];
        persistExtra(() => saveSubmissions(submissions));
        return { ...prev, submissions };
      });
    },
    [persistExtra]
  );

  const removeSubmission = useCallback(
    (id: string) => {
      setExtras((prev) => {
        const submissions = prev.submissions.filter((r) => r.id !== id);
        persistExtra(() => saveSubmissions(submissions));
        return { ...prev, submissions };
      });
    },
    [persistExtra]
  );

  const exportBackup = useCallback(() => {
    return exportAllDataAsJson({
      books,
      characters,
      worlds,
      lessonProgress,
      settings,
      extras,
    });
  }, [books, characters, worlds, lessonProgress, settings, extras]);

  const importBackup = useCallback(async (jsonText: string) => {
    const parsed = parseImportedJson(jsonText);
    try {
      await syncAtelierCollections({
        books: parsed.books,
        characters: parsed.characters,
        worlds: parsed.worlds,
        lessonProgress: parsed.lessonProgress,
      });
    } catch (error) {
      throw reportWriteError(error);
    }
    // 이 기기의 API 키·가족 PIN·연결 방식은 백업 값으로 바꾸지 않는다
    setSettings((prev) => {
      const merged = mergeImportedSettings(prev, parsed.settings);
      saveSettings(merged);
      return merged;
    });
    setBooks(parsed.books);
    setCharacters(parsed.characters);
    setWorlds(parsed.worlds);
    setLessonProgress(parsed.lessonProgress);
    // 예전 백업에는 쓰기 기록이 없다 → 그때는 이 기기 기록을 그대로 둔다
    if (parsed.extras) {
      const imported = parsed.extras;
      try {
        saveAllExtras(imported);
      } catch (error) {
        throw reportWriteError(error);
      }
      setExtras(imported);
    }
    setLoadError(null);
  }, [reportWriteError]);

  const resetSampleData = useCallback(async () => {
    const seeded: Omit<AtelierState, 'settings'> = {
      books: SAMPLE_BOOKS,
      characters: SAMPLE_CHARACTERS,
      worlds: SAMPLE_WORLDS,
      lessonProgress: {},
    };
    try {
      await syncAtelierCollections(seeded);
    } catch (error) {
      throw reportWriteError(error);
    }
    setBooks(SAMPLE_BOOKS);
    setCharacters(SAMPLE_CHARACTERS);
    setWorlds(SAMPLE_WORLDS);
    setLessonProgress({});
    setLoadError(null);
  }, [reportWriteError]);

  const completedLessonCount = useMemo(
    () => Object.values(lessonProgress).filter((p) => p.completed).length,
    [lessonProgress]
  );

  const userBookCount = useMemo(
    () => books.filter((b) => !b.isSample).length,
    [books]
  );

  // 배지는 '쓰기 습관' 중심 (연속 일수는 세지 않는다)
  const badges = useMemo<AuthorBadge[]>(() => {
    const hasPractice = Object.values(lessonProgress).some(
      (p) => p.practiceText.trim().length >= 10
    );
    const weekDays = countWritingDaysThisWeek(extras.daily);
    const totalRevisions = Object.values(extras.lessonNotes).reduce(
      (sum, n) => sum + n.revisions.length,
      0
    );
    // 내가 직접 쓴 쪽(AI 도움 표시 없는 쪽) 글자 수가 원고지 10매(2,000자) 이상인 책
    const hasTenSheets = books.some(
      (b) =>
        !b.isSample &&
        b.pages
          .filter((p) => !p.aiAssisted)
          .reduce((sum, p) => sum + p.text.replace(/\s/g, '').length, 0) >= 2000
    );
    const hasSubmissionDraft = books.some(
      (b) => !b.isSample && Boolean(b.submission?.synopsis.trim() && b.submission?.intent.trim())
    );
    const hasSubmitted = extras.submissions.some((r) => r.status !== 'preparing');

    return [
      {
        id: 'first-seed',
        title: '첫 글감 씨앗',
        description: '오늘의 10분을 쓰거나 수업 실습 글을 남겼어요',
        earned: extras.daily.length > 0 || hasPractice,
        icon: '🌱',
      },
      {
        id: 'week-three',
        title: '이번 주 3일 쓰기',
        description: `이번 주에 ${WEEKLY_GOAL_DAYS}일 이상 10분 쓰기를 했어요 (지금 ${weekDays}일)`,
        earned: weekDays >= WEEKLY_GOAL_DAYS,
        icon: '🗓️',
      },
      {
        id: 'rewrite-three',
        title: '다시 쓰기 세 번',
        description: `수업 실습을 고쳐 쓴 기록이 3번 쌓였어요 (지금 ${totalRevisions}번)`,
        earned: totalRevisions >= 3,
        icon: '✍️',
      },
      {
        id: 'ten-sheets',
        title: '원고지 10매',
        description: '내 손으로 쓴 글이 한 작품에 원고지 10매(2,000자)를 넘었어요',
        earned: hasTenSheets,
        icon: '📜',
      },
      {
        id: 'submission-ready',
        title: '투고 원고 준비',
        description: '기획 의도와 줄거리를 갖춘 투고 원고를 만들었어요',
        earned: hasSubmissionDraft,
        icon: '📮',
      },
      {
        id: 'first-submit',
        title: '첫 투고',
        description: '투고 기록장에 실제로 낸 원고를 적었어요',
        earned: hasSubmitted,
        icon: '✉️',
      },
      {
        id: 'master-graduate',
        title: '별숲 아카데미 수료',
        description: `${CURRICULUM_LESSONS.length}강의 모든 동화 작법 수업을 마쳤어요`,
        earned: completedLessonCount >= CURRICULUM_LESSONS.length,
        icon: '🏆',
      },
    ];
  }, [books, completedLessonCount, extras, lessonProgress]);

  return {
    isLoaded,
    loadError,
    books,
    characters,
    worlds,
    lessonProgress,
    settings: settings ?? DEFAULT_SETTINGS,
    completedLessonCount,
    totalLessonCount: CURRICULUM_LESSONS.length,
    userBookCount,
    badges,
    extras: extras ?? EMPTY_EXTRAS,
    updateLessonNote,
    updateGraduation,
    addDailyEntry,
    removeDailyEntry,
    upsertSubmission,
    removeSubmission,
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
