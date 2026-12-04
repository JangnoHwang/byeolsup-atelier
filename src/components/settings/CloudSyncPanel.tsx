import { useState } from 'react';
import { Cloud, CloudOff, Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react';
import type { CloudSyncState } from '../../store/useCloudSync';

interface CloudSyncPanelProps {
  cloud: CloudSyncState;
  familyPin: string;
  onChangePin: (pin: string) => void;
}

function formatTime(iso?: string): string {
  if (!iso) return '아직 맞춘 적 없어요';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '아직 맞춘 적 없어요';
  const diffMin = Math.round((Date.now() - t.getTime()) / 60000);
  if (diffMin < 1) return '방금';
  if (diffMin < 60) return `${diffMin}분 전`;
  return t.toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** 설정 → PC·휴대폰 같이 보기 (서버 저장) */
export function CloudSyncPanel({ cloud, familyPin, onChangePin }: CloudSyncPanelProps) {
  const [showPin, setShowPin] = useState(false);
  const hasPin = Boolean(familyPin.trim());
  // 창을 열 때 비어 있었으면 입력하는 동안 칸이 사라지지 않게 계속 보여 준다
  const [askPin] = useState(!hasPin);
  const running = cloud.status === 'running';

  return (
    <section className="rounded-2xl border border-[#CFE0D3] bg-[#F1F7F2]/70 p-4 space-y-3">
      <div className="flex items-center gap-2">
        {cloud.enabled ? (
          <Cloud className="w-4 h-4 text-[#3F7A52]" />
        ) : (
          <CloudOff className="w-4 h-4 text-[#8A7E72]" />
        )}
        <h4 className="text-sm font-bold text-[#2F2822]">PC·휴대폰 같이 보기 (서버 저장)</h4>
      </div>
      <p className="text-xs text-[#5B5048] leading-relaxed">
        켜 두면 휴대폰 앱에서 쓴 원고가 PC에서도 보이고, PC에서 쓴 원고도 휴대폰에서 보여요.
        동화책·내 캐릭터·내 세계관·수업 기록·쓰기 기록이 가족 서버에 함께 저장돼요.
        인터넷이 없을 때도 이 기기에는 그대로 저장되고, 다시 연결되면 저절로 맞춰져요.
      </p>

      {askPin && (
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#2F2822]">
            가족 비밀번호 — AI 연결에 쓰는 것과 같은 비밀번호예요
          </span>
          <div className="relative">
            <input
              type={showPin ? 'text' : 'password'}
              value={familyPin}
              onChange={(e) => onChangePin(e.target.value)}
              placeholder="가족 비밀번호"
              autoComplete="off"
              className="w-full rounded-xl border border-[#E8DFD1] bg-white px-3 py-2.5 pr-11 text-base sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              aria-label="가족 비밀번호 보이기 전환"
              className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-[#8A7E72] cursor-pointer"
            >
              {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </label>
      )}

      <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
        <input
          type="checkbox"
          checked={cloud.enabled}
          onChange={(e) => {
            cloud.setEnabled(e.target.checked);
            // 켜면 바로 한 번 맞춰 본다 (비밀번호가 맞는지도 여기서 확인된다)
            if (e.target.checked && hasPin) void cloud.syncNow('manual');
          }}
          className="w-5 h-5 accent-[#3F7A52] cursor-pointer"
        />
        <span className="text-sm font-medium text-[#2F2822]">
          서버 저장 켜기 {cloud.enabled ? '(켜짐)' : '(꺼짐)'}
        </span>
      </label>

      {cloud.enabled && (
        <div className="space-y-2">
          <button
            type="button"
            disabled={running || !hasPin}
            onClick={() => void cloud.syncNow('manual')}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#3F7A52] hover:bg-[#356846] disabled:opacity-50 text-white text-sm font-medium cursor-pointer disabled:cursor-not-allowed"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>{running ? cloud.progress || '맞추는 중…' : '지금 서버와 맞추기'}</span>
          </button>
          <p className="text-xs text-[#5B5048]">마지막으로 맞춘 때: {formatTime(cloud.lastSyncAt)}</p>
          {cloud.message && !running && (
            <p
              className={`text-xs rounded-xl px-3 py-2 ${
                cloud.status === 'error'
                  ? 'bg-[#F9EAE4] text-[#B35638]'
                  : cloud.status === 'offline'
                  ? 'bg-[#FAF6EE] text-[#9A6B4F]'
                  : 'bg-white/70 text-[#3F5A47]'
              }`}
            >
              {cloud.message}
            </p>
          )}
          {!hasPin && (
            <p className="text-xs text-[#B35638]">가족 비밀번호를 넣어야 맞출 수 있어요.</p>
          )}
          {hasPin && !cloud.autoReady && !running && (
            <p className="text-xs text-[#9A6B4F]">
              「지금 서버와 맞추기」를 한 번 눌러 성공하면, 그다음부터는 저절로 맞춰요.
            </p>
          )}
        </div>
      )}

      <details className="text-xs text-[#5B5048]">
        <summary className="cursor-pointer min-h-[32px] flex items-center font-medium">
          두 기기에서 같은 글을 고치면 어떻게 되나요?
        </summary>
        <ul className="mt-1 space-y-1 list-disc pl-5 leading-relaxed">
          <li>덮어써서 글이 사라지지 않아요. 가장 최근에 고친 글을 쓰고, 다른 쪽 글은 그 책의 「판본」에 &quot;다른 기기에서 고친 판&quot;으로 남겨 둬요.</li>
          <li>서버도 고치기 직전 판을 항목마다 8개까지 따로 보관해요.</li>
          <li>책을 한꺼번에 3권 넘게 지우는 변경은 자동으로 하지 않고, 「지금 서버와 맞추기」를 눌렀을 때 한 번 더 물어봐요.</li>
          <li>그림도 함께 올라가요. 큰 그림은 올릴 때 크기를 줄여서 저장해요.</li>
        </ul>
      </details>
    </section>
  );
}
