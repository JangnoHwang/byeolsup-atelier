import { registerPlugin } from '@capacitor/core';
import { isNativeApp } from './fileExport';

/** android/app/.../AtelierPrintPlugin.java — 안드로이드 인쇄 창(PDF로 저장 가능)을 연다 */
interface AtelierPrintPlugin {
  print(options: { name: string }): Promise<void>;
}

const AtelierPrint = registerPlugin<AtelierPrintPlugin>('AtelierPrint');

/**
 * 지금 화면을 인쇄용 스타일로 인쇄한다.
 * - 웹: 브라우저 인쇄 창 (대상: "PDF로 저장")
 * - 안드로이드 앱: 안드로이드 인쇄 창 (프린터: "PDF로 저장"). 인쇄 창이 닫히면 끝난다.
 * 예전 앱처럼 인쇄 기능이 없으면 오류를 던진다.
 */
export async function printCurrentPage(name: string): Promise<void> {
  if (isNativeApp()) {
    await AtelierPrint.print({ name: name.trim() || '별숲 아틀리에' });
    return;
  }
  window.print();
}

export const NATIVE_PRINT_HINT = '인쇄 창이 열리면 위쪽 프린터를 "PDF로 저장"으로 고른 뒤 PDF 단추를 누르세요.';

export const PRINT_FAILED_MESSAGE =
  '인쇄 창을 열지 못했어요. 최신 앱으로 업데이트하거나, 웹 주소(byeolsup-atelier.vercel.app)에서 저장해 주세요.';
