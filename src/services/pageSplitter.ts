/**
 * 쪽 나누기 — 긴 글을 그림책 장면(쪽)으로 나눈다. 글은 한 글자도 바꾸지 않는다.
 */
import type { AgeGroup, StoryPage } from '../types';

export type SplitMethod = 'blankLine' | 'sentences' | 'ai';

/** 연령별로 한 쪽에 넣기 좋은 문장 수 (aiService 의 연령 기준과 맞춤) */
export const SENTENCES_PER_PAGE: Record<AgeGroup, number> = {
  toddler: 2,
  kindergarten: 3,
  elementary: 5,
};

/** 문단 하나를 문장으로 (줄바꿈은 문단 경계로 이미 나뉨) */
function splitSentencesKeepSpacing(paragraph: string): string[] {
  const matched = paragraph.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*)?\s*/g);
  if (!matched) return [paragraph];
  return matched.filter((s) => s.trim());
}

function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** 빈 줄(문단)마다 한 쪽. 빈 줄이 없으면 줄바꿈마다 */
function splitByBlankLine(text: string): string[] {
  const paras = paragraphs(text);
  if (paras.length > 1) return paras;
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length > 1 ? lines : paras;
}

/** 문장 수로 나누기. 문단이 끝나면 목표의 절반 이상 모였을 때 끊는다 */
function splitBySentences(text: string, perPage: number): string[] {
  const out: string[] = [];
  let bucket: string[] = [];
  let count = 0;
  const flush = () => {
    const joined = bucket.join('').trim();
    if (joined) out.push(joined);
    bucket = [];
    count = 0;
  };
  for (const para of paragraphs(text)) {
    for (const sentence of splitSentencesKeepSpacing(para)) {
      bucket.push(sentence);
      count += 1;
      if (count >= perPage) flush();
    }
    if (count >= Math.ceil(perPage / 2)) flush();
    else if (bucket.length > 0) bucket.push('\n');
  }
  flush();
  return out;
}

export function splitText(text: string, method: SplitMethod, perPage: number): string[] {
  // 'ai' 는 화면에서 AI 결과(sentenceUnits + chunksFromStarts)로 따로 만든다
  const chunks = method === 'blankLine' ? splitByBlankLine(text) : splitBySentences(text, Math.max(1, perPage));
  return chunks.map((c) => c.replace(/\n+$/g, '').trim()).filter(Boolean);
}

/** AI 장면 나누기용: 글 전체를 문장 단위로 (문단 끝 표시 포함). 문장 글자는 그대로 */
export interface SentenceUnit {
  text: string;
  paragraphEnd: boolean;
}

export function sentenceUnits(text: string): SentenceUnit[] {
  const out: SentenceUnit[] = [];
  for (const para of paragraphs(text)) {
    const sentences = splitSentencesKeepSpacing(para);
    sentences.forEach((sentence, i) => out.push({ text: sentence, paragraphEnd: i === sentences.length - 1 }));
  }
  return out;
}

/** 쪽이 시작하는 문장 번호들로 조각을 만든다 (글은 바꾸지 않고, 문단 끝은 빈 줄로 둔다) */
export function chunksFromStarts(units: SentenceUnit[], starts: number[]): string[] {
  const valid = [...new Set(starts.filter((n) => Number.isInteger(n) && n > 0 && n < units.length))].sort((a, b) => a - b);
  const bounds = [0, ...valid, units.length];
  const chunks: string[] = [];
  for (let i = 0; i < bounds.length - 1; i += 1) {
    let joined = '';
    for (let j = bounds[i]; j < bounds[i + 1]; j += 1) {
      joined += units[j].text;
      if (units[j].paragraphEnd && j < bounds[i + 1] - 1) joined = `${joined.trimEnd()}\n\n`;
    }
    if (joined.trim()) chunks.push(joined.trim());
  }
  return chunks;
}

/** 커서 자리에서 둘로 */
export function splitAtCursor(text: string, cursor: number): [string, string] {
  const at = Math.max(0, Math.min(text.length, cursor));
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}

/**
 * pages 의 index 번째 쪽을 chunks 로 바꾼다.
 * 첫 조각은 원래 쪽(그림·장면 메모·구도 그대로), 나머지는 새 쪽(글만).
 */
export function applySplit(pages: StoryPage[], index: number, chunks: string[], scenes?: string[]): StoryPage[] {
  const target = pages[index];
  if (!target || chunks.length === 0) return pages;
  const stamp = Date.now();
  const first: StoryPage = {
    ...target,
    text: chunks[0],
    sceneDescription: target.sceneDescription.trim() || scenes?.[0]?.trim() || '',
  };
  const added: StoryPage[] = chunks.slice(1).map((text, i) => ({
    id: `page-${stamp}-${i + 2}`,
    pageNumber: 0,
    text,
    sceneDescription: scenes?.[i + 1]?.trim() ?? '',
    imagePrompt: '',
    narrationNote: '',
    aiAssisted: target.aiAssisted,
  }));
  return [...pages.slice(0, index), first, ...added, ...pages.slice(index + 1)].map((p, i) => ({
    ...p,
    pageNumber: i + 1,
  }));
}

/** index 쪽과 다음 쪽을 합친다 (다음 쪽 그림은 없을 때만 가져온다) */
export function mergeWithNext(pages: StoryPage[], index: number): StoryPage[] {
  const a = pages[index];
  const b = pages[index + 1];
  if (!a || !b) return pages;
  const merged: StoryPage = {
    ...a,
    text: [a.text.trim(), b.text.trim()].filter(Boolean).join('\n\n'),
    imageUrl: a.imageUrl ?? b.imageUrl,
    isSketch: a.imageUrl ? a.isSketch : b.isSketch,
    aiAssisted: a.aiAssisted || b.aiAssisted ? true : undefined,
  };
  return [...pages.slice(0, index), merged, ...pages.slice(index + 2)].map((p, i) => ({
    ...p,
    pageNumber: i + 1,
  }));
}
