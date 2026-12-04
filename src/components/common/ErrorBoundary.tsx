import { Component, type ErrorInfo, type ReactNode } from 'react';
import { exportRawDatabaseJson } from '../../services/storage';
import { copyText, isNativeApp, stripEmbeddedImages } from '../../services/fileExport';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  backupStatus: 'idle' | 'working' | 'done' | 'failed';
}

/** 화면 그리기 중 오류가 나도 하얀 화면 대신 안내와 비상 백업 버튼을 보여 준다 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, backupStatus: 'idle' };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary] 화면 오류:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleDownloadBackup = async () => {
    this.setState({ backupStatus: 'working' });
    try {
      const json = await exportRawDatabaseJson();
      // 안드로이드 앱 안에서는 파일 내려받기가 안 되므로 글자(그림 빼고)로 복사한다
      if (isNativeApp()) {
        const ok = await copyText(stripEmbeddedImages(json));
        this.setState({ backupStatus: ok ? 'done' : 'failed' });
        return;
      }
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `byeolsup-atelier-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.setState({ backupStatus: 'done' });
    } catch (error) {
      console.error('[ErrorBoundary] 비상 백업 실패:', error);
      this.setState({ backupStatus: 'failed' });
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    const { backupStatus } = this.state;
    return (
      <div className="min-h-screen paper-texture flex items-center justify-center p-6">
        <div
          role="alert"
          className="atelier-card max-w-md w-full rounded-3xl px-6 py-7 text-center space-y-4 bg-[#FFFDF9]"
        >
          <p className="font-serif-book font-bold text-xl text-[#2F2822]">문제가 생겼어요</p>
          <p className="text-sm text-[#6B5E52] leading-relaxed">
            화면을 그리다가 오류가 났어요. 새로고침하면 대부분 다시 열려요.
            <br />
            걱정되면 먼저 작품 백업을 내려받아 두세요.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-11 rounded-2xl bg-[#2F2822] text-[#FFFDF9] px-5 py-2.5 text-sm font-bold"
            >
              새로고침
            </button>
            <button
              type="button"
              onClick={() => void this.handleDownloadBackup()}
              disabled={backupStatus === 'working'}
              className="min-h-11 rounded-2xl border border-[#D9CDBC] bg-[#FAF6EE] text-[#2F2822] px-5 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {backupStatus === 'working' ? '백업 만드는 중...' : '작품 백업 내려받기'}
            </button>
          </div>
          {backupStatus === 'done' && (
            <p className="text-xs text-[#4E7A5A]">
              {isNativeApp()
                ? '작품을 글자로 복사했어요. 카카오톡 "나와의 채팅"이나 메모 앱에 붙여 넣어 두세요. 설정 → 글자로 붙여 넣어 불러오기로 되살릴 수 있어요.'
                : '백업 파일을 내려받았어요. 설정 → 백업 불러오기로 되살릴 수 있어요.'}
            </p>
          )}
          {backupStatus === 'failed' && (
            <p className="text-xs text-[#A4452A]">백업을 만들지 못했어요. 새로고침한 뒤 설정에서 다시 해 주세요.</p>
          )}
        </div>
      </div>
    );
  }
}
