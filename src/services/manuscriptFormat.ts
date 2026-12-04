/**
 * 투고 원고(A4) 만들기 — 출판사 투고 / 공모전 익명 응모.
 * 바탕체 11pt, 줄 간격 160%, 표지 → 기획 의도·줄거리(·작가 소개) → 본문.
 */
import { countManuscriptPaper } from './rhythmAnalyzer';
import type { StoryBook, SubmissionInfo } from '../types';

export const SUBMISSION_CATEGORY_LABEL: Record<SubmissionInfo['category'], string> = {
  'picture-book': '그림책 글',
  'short-story': '단편동화',
};

export function defaultSubmissionInfo(book: StoryBook): SubmissionInfo {
  return {
    mode: 'contest',
    category: book.ageGroup === 'elementary' ? 'short-story' : 'picture-book',
    realName: '',
    penName: book.authorName || '',
    contact: '',
    intent: '',
    synopsis: '',
    authorBio: '',
  };
}

export interface ManuscriptOptions {
  /** 그림책 글일 때 장면마다 [그림 메모] 넣기 */
  includeSceneNotes: boolean;
}

export interface ManuscriptBodyBlock {
  label?: string;
  sceneNote?: string;
  paragraphs: string[];
}

export interface ManuscriptDoc {
  title: string;
  categoryLabel: string;
  charCount: number;
  sheets: number;
  sceneCount: number;
  /** 표지에 넣을 이름 줄 (익명이면 빈 배열) */
  identityLines: string[];
  anonymous: boolean;
  intent: string;
  synopsis: string;
  authorBio: string;
  body: ManuscriptBodyBlock[];
}

function paragraphsOf(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);
}

export function buildManuscript(
  book: StoryBook,
  info: SubmissionInfo,
  options: ManuscriptOptions
): ManuscriptDoc {
  const anonymous = info.mode === 'contest';
  const pages = book.pages.filter((p) => p.text.trim());
  const allText = pages.map((p) => p.text).join('\n');
  const paper = countManuscriptPaper(allText);
  const isPictureBook = info.category === 'picture-book';

  const body: ManuscriptBodyBlock[] = isPictureBook
    ? pages.map((p, i) => ({
        label: `${i + 1}장면`,
        sceneNote:
          options.includeSceneNotes && p.sceneDescription.trim()
            ? p.sceneDescription.trim()
            : undefined,
        paragraphs: paragraphsOf(p.text),
      }))
    : [{ paragraphs: pages.flatMap((p) => paragraphsOf(p.text)) }];

  const identityLines: string[] = [];
  if (!anonymous) {
    const name = info.penName.trim();
    const real = info.realName.trim();
    if (name && real && name !== real) identityLines.push(`${name} (본명 ${real})`);
    else if (name || real) identityLines.push(name || real);
    if (info.contact.trim()) identityLines.push(info.contact.trim());
  }

  return {
    title: book.title.trim() || '제목 없는 동화',
    categoryLabel: SUBMISSION_CATEGORY_LABEL[info.category],
    charCount: paper.charCount,
    sheets: paper.sheets,
    sceneCount: pages.length,
    identityLines,
    anonymous,
    intent: info.intent.trim(),
    synopsis: info.synopsis.trim(),
    authorBio: anonymous ? '' : info.authorBio.trim(),
    body,
  };
}

export interface ManuscriptWarning {
  level: 'warn' | 'info';
  message: string;
}

/** 내기 전에 확인할 것들 */
export function checkManuscript(book: StoryBook, info: SubmissionInfo, doc: ManuscriptDoc): ManuscriptWarning[] {
  const warnings: ManuscriptWarning[] = [];
  if (doc.charCount === 0) {
    warnings.push({ level: 'warn', message: '본문이 비어 있어요. 집필실에서 먼저 원고를 써 주세요.' });
  }
  if (!doc.intent) warnings.push({ level: 'info', message: '기획 의도가 비어 있어요.' });
  if (!doc.synopsis) warnings.push({ level: 'info', message: '줄거리가 비어 있어요.' });

  if (info.mode === 'contest') {
    // 익명 심사: 본문·기획 의도·줄거리에 이름이 들어가면 안 된다
    const names = [info.realName, info.penName, book.authorName]
      .map((n) => n.trim())
      .filter((n) => n.length >= 2);
    const haystack = [
      doc.title,
      doc.intent,
      doc.synopsis,
      ...doc.body.flatMap((b) => b.paragraphs),
    ].join('\n');
    const found = [...new Set(names.filter((n) => haystack.includes(n)))];
    if (found.length > 0) {
      warnings.push({
        level: 'warn',
        message: `익명 응모인데 원고 안에 이름(${found.join(', ')})이 보여요. 심사에서 빠질 수 있으니 지워 주세요.`,
      });
    }
  } else if (!info.penName.trim() && !info.realName.trim()) {
    warnings.push({ level: 'info', message: '출판사 투고에는 이름(필명)과 연락처를 넣어 주세요.' });
  }

  const aiPages = book.pages.filter((p) => p.aiAssisted && p.text.trim()).length;
  if (aiPages > 0) {
    warnings.push({
      level: 'warn',
      message: `'AI 도움' 표시가 있는 쪽이 ${aiPages}개 있어요. 공모전 요강의 AI 사용 규정을 꼭 확인하고, 내 글로 고쳐 써 주세요.`,
    });
  }

  if (info.category === 'picture-book' && doc.sceneCount > 0 && (doc.sceneCount < 12 || doc.sceneCount > 16)) {
    warnings.push({
      level: 'info',
      message: `그림책은 보통 12~16장면(32쪽 책)이에요. 지금 ${doc.sceneCount}장면이에요.`,
    });
  }
  return warnings;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Word·한글에서 열 수 있는 .doc (HTML) 파일 내용 */
export function manuscriptToWordHtml(doc: ManuscriptDoc): string {
  const pageBreak = '<br clear="all" style="page-break-before:always" />';
  const p = (text: string, cls = '') =>
    `<p${cls ? ` class="${cls}"` : ''}>${escapeHtml(text)}</p>`;

  const cover = [
    p(doc.categoryLabel, 'meta'),
    `<h1>${escapeHtml(doc.title)}</h1>`,
    p(`원고 분량: 200자 원고지 약 ${doc.sheets}매 (${doc.charCount.toLocaleString()}자${doc.body.length > 1 ? `, ${doc.sceneCount}장면` : ''})`, 'meta'),
    ...(doc.anonymous
      ? [p('익명 심사용 원고 — 이름과 연락처는 응모 신청서에 따로 적습니다.', 'meta')]
      : doc.identityLines.map((l) => p(l, 'meta'))),
  ].join('\n');

  const front = [
    doc.intent ? `<h2>기획 의도</h2>\n${doc.intent.split('\n').filter(Boolean).map((t) => p(t)).join('\n')}` : '',
    doc.synopsis ? `<h2>줄거리</h2>\n${doc.synopsis.split('\n').filter(Boolean).map((t) => p(t)).join('\n')}` : '',
    doc.authorBio ? `<h2>작가 소개</h2>\n${doc.authorBio.split('\n').filter(Boolean).map((t) => p(t)).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = doc.body
    .map((block) =>
      [
        block.label ? `<h3>${escapeHtml(block.label)}</h3>` : '',
        block.sceneNote ? p(`[그림 메모] ${block.sceneNote}`, 'note') : '',
        ...block.paragraphs.map((t) => p(t)),
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n');

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.title)}</title>
<style>
@page Section1 { size: 595.3pt 841.9pt; margin: 72pt 70pt 72pt 70pt; }
div.Section1 { page: Section1; }
body { font-family: '바탕', Batang, 'Gowun Batang', serif; font-size: 11pt; line-height: 160%; }
p { margin: 0 0 4pt 0; text-indent: 11pt; }
p.meta { text-indent: 0; text-align: center; margin-bottom: 8pt; }
p.note { text-indent: 0; color: #555555; font-size: 10pt; }
h1 { font-size: 18pt; text-align: center; margin: 120pt 0 24pt 0; }
h2 { font-size: 13pt; margin: 18pt 0 8pt 0; }
h3 { font-size: 11pt; margin: 14pt 0 4pt 0; }
</style>
</head>
<body>
<div class="Section1">
${cover}
${front ? `${pageBreak}\n${front}` : ''}
${pageBreak}
<h2 style="text-align:center">${escapeHtml(doc.title)}</h2>
${body}
</div>
</body>
</html>`;
}

/** 붙여넣기용 글 */
export function manuscriptToPlainText(doc: ManuscriptDoc): string {
  const lines: string[] = [];
  lines.push(`[${doc.categoryLabel}] ${doc.title}`);
  lines.push(`원고 분량: 200자 원고지 약 ${doc.sheets}매 (${doc.charCount.toLocaleString()}자)`);
  if (doc.anonymous) lines.push('익명 심사용 원고');
  else lines.push(...doc.identityLines);
  if (doc.intent) lines.push('', '■ 기획 의도', doc.intent);
  if (doc.synopsis) lines.push('', '■ 줄거리', doc.synopsis);
  if (doc.authorBio) lines.push('', '■ 작가 소개', doc.authorBio);
  lines.push('', `■ 본문 — ${doc.title}`);
  for (const block of doc.body) {
    lines.push('');
    if (block.label) lines.push(`(${block.label})`);
    if (block.sceneNote) lines.push(`[그림 메모] ${block.sceneNote}`);
    lines.push(...block.paragraphs);
  }
  return lines.join('\n');
}
