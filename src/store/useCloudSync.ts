import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describeSyncResult,
  loadSyncConfig,
  pinFingerprint,
  runCloudSync,
  saveSyncConfig,
  SyncError,
  type RemoteOp,
  type SyncConfig,
  type SyncSnapshot,
} from '../services/cloudSync';
import type { AuthorSettings } from '../types';

/** 서버 맞추기에 필요한 저장소(store) 부분 */
interface SyncableStore {
  isLoaded: boolean;
  loadError: string | null;
  settings: AuthorSettings;
  books: unknown;
  characters: unknown;
  worlds: unknown;
  lessonProgress: unknown;
  extras: unknown;
  getSyncSnapshot: () => SyncSnapshot;
  applyRemote: (ops: RemoteOp[]) => Promise<Set<string>>;
}

export type CloudSyncStatus = 'idle' | 'running' | 'ok' | 'error' | 'offline';

export interface CloudSyncState {
  enabled: boolean;
  status: CloudSyncStatus;
  /** 마지막 결과·오류 한 줄 */
  message: string;
  /** 맞추는 동안 지금 하는 일 */
  progress: string;
  lastSyncAt?: string;
  setEnabled: (enabled: boolean) => void;
  /** 자동 맞추기가 돌고 있는지 (직접 맞추기에 한 번 성공해야 켜짐) */
  autoReady: boolean;
  syncNow: (mode?: 'manual' | 'auto') => Promise<void>;
}

const CHANGE_DELAY_MS = 8_000; // 고친 뒤 8초 쉬면 올린다
const RESUME_GAP_MS = 30_000; // 화면으로 돌아왔을 때 30초에 한 번까지

export function useCloudSync(store: SyncableStore, notify: (message: string) => void): CloudSyncState {
  const [config, setConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [status, setStatus] = useState<CloudSyncStatus>('idle');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');

  const storeRef = useRef(store);
  storeRef.current = store;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const lastAttemptRef = useRef(0);
  const runningRef = useRef(false);
  const againRef = useRef(false);

  // 자동 맞추기는 '직접 맞추기에 한 번 성공한 비밀번호'일 때만 한다.
  // (비밀번호를 치는 도중이나 틀린 비밀번호로 계속 시도해 15분 잠기는 일을 막는다)
  const pin = store.settings.familyPin.trim();
  const [pausedUntil, setPausedUntil] = useState(0);
  const ready =
    config.enabled &&
    store.isLoaded &&
    !store.loadError &&
    Boolean(pin) &&
    config.verifiedPin === pinFingerprint(pin) &&
    pausedUntil <= Date.now();

  const syncNow = useCallback(async (mode: 'manual' | 'auto' = 'manual') => {
    const s = storeRef.current;
    if (!s.isLoaded || s.loadError) return;
    if (runningRef.current) {
      // 맞추는 중에 또 고쳤다 → 끝나면 한 번 더
      againRef.current = true;
      return;
    }
    runningRef.current = true;
    lastAttemptRef.current = Date.now();
    setStatus('running');
    setProgress('서버와 맞추는 중…');
    try {
      const result = await runCloudSync({
        settings: s.settings,
        getSnapshot: () => storeRef.current.getSyncSnapshot(),
        applyRemote: (ops) => storeRef.current.applyRemote(ops),
        confirmDeletes:
          mode === 'manual'
            ? (titles) =>
                window.confirm(
                  `다른 기기에서 지운 책(또는 이 기기에서 지운 책)이 ${titles.length}권 있어요.\n\n` +
                    `${titles.slice(0, 5).map((t) => `· ${t}`).join('\n')}${titles.length > 5 ? '\n· …' : ''}\n\n` +
                    '양쪽에서 모두 지울까요? (서버 보관함에는 남아요)'
                )
            : undefined,
        onProgress: setProgress,
      });
      const line = describeSyncResult(result);
      const now = new Date().toISOString();
      setConfig((prev) => {
        const next = { ...prev, lastSyncAt: now, verifiedPin: pinFingerprint(s.settings.familyPin.trim()) };
        saveSyncConfig(next);
        return next;
      });
      setStatus('ok');
      setMessage(line);
      // 자동 맞추기는 다른 기기 글을 받아왔거나 부딪침이 있을 때만 알린다
      if (mode === 'manual' || result.pulled > 0 || result.conflicts > 0 || result.heldDeletes > 0 || result.removedHere > 0) {
        notifyRef.current(line);
      }
    } catch (error) {
      const offline = error instanceof SyncError && error.offline;
      const text =
        error instanceof SyncError
          ? error.message
          : '서버와 맞추다가 문제가 생겼어요. 이 기기에는 그대로 저장돼 있어요.';
      if (!(error instanceof SyncError)) console.warn('[sync] 맞추기 오류:', error);
      if (error instanceof SyncError && error.badPin) {
        // 틀린 비밀번호 → 다시 직접 맞추기에 성공할 때까지 자동으로 하지 않는다
        setConfig((prev) => {
          const next = { ...prev, verifiedPin: undefined };
          saveSyncConfig(next);
          return next;
        });
      }
      if (error instanceof SyncError && error.locked) {
        setPausedUntil(Date.now() + 15 * 60 * 1000);
        window.setTimeout(() => setPausedUntil(0), 15 * 60 * 1000 + 1000);
      }
      setStatus(offline ? 'offline' : 'error');
      setMessage(text);
      if (mode === 'manual') notifyRef.current(text);
    } finally {
      setProgress('');
      runningRef.current = false;
      if (againRef.current) {
        againRef.current = false;
        window.setTimeout(() => void syncNowRef.current('auto'), 2_000);
      }
    }
  }, []);
  const syncNowRef = useRef(syncNow);
  syncNowRef.current = syncNow;

  const setEnabled = useCallback(
    (enabled: boolean) => {
      setConfig((prev) => {
        const next = { ...prev, enabled };
        saveSyncConfig(next);
        return next;
      });
      if (!enabled) {
        setStatus('idle');
        setMessage('');
      }
    },
    []
  );

  // 켜져 있으면: 앱을 열 때 한 번. 비밀번호를 치는 중이면 다 칠 때까지(3초 쉼) 기다린다
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => void syncNow('auto'), 3_000);
    return () => window.clearTimeout(timer);
  }, [ready, pin, syncNow]);

  // 화면으로 돌아왔을 때·인터넷이 다시 연결됐을 때
  useEffect(() => {
    if (!ready) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastAttemptRef.current < RESUME_GAP_MS) return;
      void syncNow('auto');
    };
    const onOnline = () => void syncNow('auto');
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [ready, syncNow]);

  // 고친 뒤 잠시 쉬면 올린다 (첫 불러오기는 건너뜀)
  const firstChangeRef = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (firstChangeRef.current) {
      firstChangeRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => void syncNow('auto'), CHANGE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ready, syncNow, store.books, store.characters, store.worlds, store.lessonProgress, store.extras]);

  return {
    enabled: config.enabled,
    status,
    message,
    progress,
    lastSyncAt: config.lastSyncAt,
    setEnabled,
    syncNow,
    autoReady: ready,
  };
}
