import { Capacitor } from '@capacitor/core';

/** 휴대폰 앱(APK) 안에서 열렸는지 — 앱 안에서는 인쇄·파일 내려받기가 막힐 수 있다 */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * 백업 글에서 기기 안에 들어 있는 그림(data:image...)만 뺀다.
 * 휴대폰 클립보드는 아주 긴 글을 못 담기 때문에, 복사용 백업은 글만 담는다.
 */
export function stripEmbeddedImages(json: string): string {
  const data = JSON.parse(json, (_key, value) =>
    typeof value === 'string' && value.startsWith('data:image') ? undefined : value
  );
  return JSON.stringify(data);
}

/** 파일 이름에 못 쓰는 글자를 뺀다 */
export function safeFileName(name: string): string {
  return (name.trim() || '별숲 원고').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60).trim();
}

/** 글을 파일로 내려받는다 (웹 브라우저용) */
export function downloadTextFile(fileName: string, content: string, mime: string): void {
  // Word·한글이 UTF-8 로 읽도록 BOM 을 붙인다
  const blob = new Blob(['﻿', content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 글을 클립보드에 복사한다. 성공하면 true */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 아래 예비 방법으로
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** 고른 파일을 글로 읽는다 */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('파일을 읽지 못했어요.'));
    reader.readAsText(file, 'utf-8');
  });
}
