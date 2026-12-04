import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';

/** GitHub Releases의 최신 APK — 빌드할 때마다 자동으로 바뀐다 */
const APK_DOWNLOAD_URL =
  'https://github.com/JangnoHwang/byeolsup-atelier/releases/latest/download/byeolsup-atelier.apk';
const APK_RELEASES_URL = 'https://github.com/JangnoHwang/byeolsup-atelier/releases';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface MobileAppModalProps {
  deferredPrompt: BeforeInstallPromptEvent | null;
  onPromptInstall: () => Promise<void>;
  onClose: () => void;
  onNotify: (message: string) => void;
}

type GuideTab = 'ios' | 'android' | 'apk';

export function MobileAppModal({
  deferredPrompt,
  onPromptInstall,
  onClose,
  onNotify,
}: MobileAppModalProps) {
  const detectedIp = typeof __LAN_IP__ !== 'undefined' ? __LAN_IP__ : 'localhost';
  const defaultPort =
    typeof window !== 'undefined' && window.location.port
      ? window.location.port
      : '5173';
  const initialUrl =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : `http://${detectedIp}:${defaultPort}`;

  const [targetUrl, setTargetUrl] = useState(initialUrl);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [guideTab, setGuideTab] = useState<GuideTab>('ios');

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  useEffect(() => {
    let active = true;
    const url = targetUrl.trim() || initialUrl;
    void QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: {
        dark: '#2F2822',
        light: '#FFFDF9',
      },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [initialUrl, targetUrl]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      onNotify('접속 주소를 클립보드에 복사했어요!');
    } catch {
      onNotify('주소를 직접 선택해 복사해 주세요.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2F2822]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        {/* 헤더 */}
        <div className="px-6 py-4 bg-[#FAF6EE] border-b border-[#EFE7DA] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#D97757] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif-book font-bold text-lg text-[#2F2822]">
                스마트폰 앱으로 설치하기
              </h2>
              <p className="text-xs text-[#6B5E52]">
                아이폰·갤럭시 모두 홈 화면에 아이콘을 추가해 앱처럼 쓸 수 있어요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-[#6B5E52] cursor-pointer"
            aria-label="스마트폰 앱 안내 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* 이미 앱 모드 실행 중이거나 바로 설치 가능할 때 */}
          {isStandalone ? (
            <div className="rounded-2xl bg-[#EAF1EB] border border-[#C9DEC9] p-4 flex items-center gap-3 text-sm text-[#3C5B42]">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                지금 앱(전체 화면)으로 실행 중이에요!
              </span>
            </div>
          ) : deferredPrompt ? (
            <div className="rounded-2xl bg-[#F9EAE4] border border-[#ECCAC0] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm text-[#2F2822]">
                <strong className="text-[#B35638]">바로 설치할 수 있어요</strong>
                <p className="text-xs text-[#6B5E52] mt-0.5">
                  버튼을 누르면 홈 화면에 「별숲 아틀리에」 아이콘이 생겨요.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onPromptInstall()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>지금 앱 설치하기</span>
              </button>
            </div>
          ) : null}

          {/* 집 Wi-Fi QR 코드 섹션 */}
          <section className="rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] p-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-5 flex flex-col items-center justify-center">
              <div className="w-44 h-44 rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] p-2.5 shadow-xs flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="스마트폰 접속 QR 코드"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-[#8B7B6B]">QR 생성 중...</span>
                )}
              </div>
              <span className="mt-2 text-[11px] text-[#6B5E52]">
                스마트폰 카메라로 QR코드를 비춰 주세요
              </span>
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#44634A]">
                <Wifi className="w-4 h-4" />
                <span>같은 Wi-Fi에서 바로 열기</span>
              </div>
              <p className="text-xs text-[#6B5E52] leading-relaxed">
                PC에서 <strong>스마트폰_연결_열기.bat</strong>을 실행한 뒤, 휴대폰 카메라로 QR코드를 찍으면 바로 열려요. (인터넷 주소가 있다면 아래 칸에 붙여 넣어 QR을 만들 수 있어요.)
              </p>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  className="flex-1 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] px-3 py-2 text-xs text-[#2F2822]"
                  aria-label="스마트폰 접속 URL"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:bg-[#F3ECE0] text-xs font-semibold text-[#2F2822] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>복사</span>
                </button>
              </div>
            </div>
          </section>

          {/* 기종별 설치 가이드 탭 */}
          <section className="space-y-3">
            <div className="grid grid-cols-3 gap-2 bg-[#FAF6EE] p-1 rounded-2xl border border-[#E8DFD1]">
              {(
                [
                  { id: 'ios', label: '아이폰 (Safari)' },
                  { id: 'android', label: '갤럭시 (Chrome)' },
                  { id: 'apk', label: '안드로이드 앱' },
                ] as { id: GuideTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGuideTab(tab.id)}
                  className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    guideTab === tab.id
                      ? 'bg-[#D97757] text-white'
                      : 'text-[#6B5E52] hover:text-[#2F2822]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {guideTab === 'ios' && (
              <div className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 space-y-2.5 text-xs text-[#2F2822]">
                <p className="font-bold text-sm">아이폰 홈 화면에 앱으로 추가하는 법</p>
                <ol className="list-decimal list-inside space-y-1.5 text-[#6B5E52] leading-relaxed">
                  <li>
                    <strong>Safari 브라우저</strong>로 위 주소(또는 QR코드)를 엽니다.
                  </li>
                  <li>
                    하단(또는 상단)의{' '}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FAF6EE] border border-[#E8DFD1] text-[#2F2822] font-semibold">
                      <Share className="w-3 h-3" /> 공유 버튼
                    </span>
                    을 누릅니다.
                  </li>
                  <li>
                    메뉴를 내려 <strong>“홈 화면에 추가”</strong>를 누른 뒤 <strong>추가</strong>를 탭하면 끝!
                  </li>
                </ol>
                <p className="text-[11px] text-[#44634A] bg-[#EAF1EB] rounded-xl px-3 py-2">
                  팁: 인터넷 주소(https://…)로 열어 두면 집 밖에서도 앱처럼 쓸 수 있어요.
                </p>
              </div>
            )}

            {guideTab === 'android' && (
              <div className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 space-y-2.5 text-xs text-[#2F2822]">
                <p className="font-bold text-sm">갤럭시 / 안드로이드 홈 화면에 설치하는 법</p>
                <ol className="list-decimal list-inside space-y-1.5 text-[#6B5E52] leading-relaxed">
                  <li>
                    <strong>Chrome</strong> 또는 <strong>삼성 인터넷</strong>으로 위 주소(또는 QR코드)를 엽니다.
                  </li>
                  <li>
                    우측 상단 <strong>메뉴(⋮)</strong> → <strong>“앱 설치”</strong> 또는{' '}
                    <strong>“홈 화면에 추가”</strong>를 선택합니다.
                  </li>
                  <li>
                    홈 화면에 <strong>별숲 아틀리에</strong> 아이콘이 생기면, 주소창 없는 전체 화면 앱으로 열려요.
                  </li>
                </ol>
                <p className="text-[11px] text-[#8A6719] bg-[#FCF4DF] rounded-xl px-3 py-2">
                  참고: 집 와이파이 주소(http://192.168…)로 열면 “홈 화면에 추가”만 보이고, 인터넷 주소(https://…)로 열면 “앱 설치”도 보여요.
                </p>
              </div>
            )}

            {guideTab === 'apk' && (
              <div className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-4 space-y-2.5 text-xs text-[#2F2822]">
                <p className="font-bold text-sm">안드로이드 앱(APK) 내려받기</p>
                <a
                  href={APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-[#D97757] text-white text-sm font-bold"
                >
                  <Download className="w-4 h-4" />
                  <span>최신 앱 내려받기 (APK)</span>
                </a>
                <p className="text-[11px] text-[#8B7B6B] break-all">
                  주소: {APK_DOWNLOAD_URL}{' '}
                  <a
                    href={APK_RELEASES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[#D97757] underline font-semibold"
                  >
                    지난 버전 목록 <ExternalLink className="w-3 h-3" />
                  </a>
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[#6B5E52] leading-relaxed">
                  <li>휴대폰 Chrome이나 삼성 인터넷에서 위 단추를 누르면 바로 내려받아져요.</li>
                  <li>
                    내려받은 <strong>byeolsup-atelier.apk</strong>를 눌러 설치해요. &quot;출처를 알 수 없는 앱&quot;을 물으면 허용해 주세요.
                  </li>
                  <li>새 버전이 나오면 같은 단추로 받아 덮어 설치하면 돼요. 작품은 그대로 남아요.</li>
                </ol>
                <p className="text-[11px] text-[#8A6719] bg-[#FCF4DF] rounded-xl px-3 py-2 leading-relaxed">
                  &quot;앱이 설치되지 않음&quot;이 나오면: 휴대폰에 예전 1.0 앱이 남아 있어서예요. 예전 앱에서 작품을 먼저 옮겨 두고, 예전 앱을 한 번만 지운 뒤 다시 설치하세요. 그다음부터는 덮어 설치돼요.
                </p>
              </div>
            )}
          </section>
        </div>

        <div className="px-6 py-3.5 border-t border-[#EFE7DA] bg-[#FAF6EE] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#2F2822] text-white text-xs font-semibold cursor-pointer"
          >
            확인했어요
          </button>
        </div>
      </div>
    </div>
  );
}
