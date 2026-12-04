import type { ArtStyleId } from '../types';

export interface DemoIllustrationOptions {
  prompt: string;
  style: ArtStyleId;
  seedText: string;
  palette?: string[];
}

interface StylePalette {
  daySkyTop: string;
  daySkyBottom: string;
  nightSkyTop: string;
  nightSkyBottom: string;
  sunsetSkyTop: string;
  sunsetSkyBottom: string;
  hillBack: string;
  hillFront: string;
  waterTop: string;
  waterBottom: string;
  accent: string;
  warmGlow: string;
  foliage: string[];
  characterMain: string;
  characterSub: string;
}

const STYLE_PALETTES: Record<ArtStyleId, StylePalette> = {
  watercolor: {
    daySkyTop: '#B9E2F5',
    daySkyBottom: '#FFF6E8',
    nightSkyTop: '#24355B',
    nightSkyBottom: '#5B6C99',
    sunsetSkyTop: '#F7B7A3',
    sunsetSkyBottom: '#FFF2CC',
    hillBack: '#A7CEB8',
    hillFront: '#7AB496',
    waterTop: '#7EC4CF',
    waterBottom: '#4A91A4',
    accent: '#F4978E',
    warmGlow: '#FFE194',
    foliage: ['#6FA98A', '#8FC1A9', '#E9B872'],
    characterMain: '#E07A5F',
    characterSub: '#F9DEC9',
  },
  pastel: {
    daySkyTop: '#D8CEF8',
    daySkyBottom: '#FFEFE5',
    nightSkyTop: '#2D2A54',
    nightSkyBottom: '#71669E',
    sunsetSkyTop: '#F9C6C9',
    sunsetSkyBottom: '#FFF4D8',
    hillBack: '#C9DFC7',
    hillFront: '#9AC6A1',
    waterTop: '#A6D1E6',
    waterBottom: '#7EA8C9',
    accent: '#F6A6B2',
    warmGlow: '#FFECAD',
    foliage: ['#95C5A7', '#B7DFC2', '#F3C1C6'],
    characterMain: '#E5989B',
    characterSub: '#FFF5EB',
  },
  'colored-pencil': {
    daySkyTop: '#CBE6F5',
    daySkyBottom: '#FCF7EC',
    nightSkyTop: '#293B5F',
    nightSkyBottom: '#536A92',
    sunsetSkyTop: '#F4B886',
    sunsetSkyBottom: '#FBF3D5',
    hillBack: '#B8D4A7',
    hillFront: '#84B07A',
    waterTop: '#8BC2D9',
    waterBottom: '#5B8FB3',
    accent: '#E76F51',
    warmGlow: '#FFD166',
    foliage: ['#6C9A65', '#99B87A', '#E9967A'],
    characterMain: '#D97248',
    characterSub: '#FBE7C6',
  },
  'paper-collage': {
    daySkyTop: '#AEE1F9',
    daySkyBottom: '#FDF3DF',
    nightSkyTop: '#1E2B4A',
    nightSkyBottom: '#3E5582',
    sunsetSkyTop: '#F29E74',
    sunsetSkyBottom: '#FCE4B8',
    hillBack: '#97C4A8',
    hillFront: '#5D9B7E',
    waterTop: '#64B6CE',
    waterBottom: '#387F9C',
    accent: '#EF6F6C',
    warmGlow: '#FDE073',
    foliage: ['#4F8F72', '#7CB899', '#F4A261'],
    characterMain: '#E76F51',
    characterSub: '#FAF0CA',
  },
  gouache: {
    daySkyTop: '#9FD3EC',
    daySkyBottom: '#FCEFD9',
    nightSkyTop: '#1D2948',
    nightSkyBottom: '#435884',
    sunsetSkyTop: '#EB8F70',
    sunsetSkyBottom: '#FCE0A6',
    hillBack: '#84B596',
    hillFront: '#4F8C6D',
    waterTop: '#5FA8C4',
    waterBottom: '#356E8A',
    accent: '#E9645B',
    warmGlow: '#FFD76F',
    foliage: ['#468265', '#6BA383', '#E8A85A'],
    characterMain: '#D86344',
    characterSub: '#FCE8CE',
  },
};

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let s = seed || 123456789;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hasAny(source: string, keywords: string[]): boolean {
  return keywords.some((kw) => source.includes(kw));
}

function buildSsrFallbackSvg(style: ArtStyleId, palette?: string[]): string {
  const base = STYLE_PALETTES[style];
  const top = palette?.[0] || base.daySkyTop;
  const bottom = palette?.[1] || base.daySkyBottom;
  const hill = palette?.[2] || base.hillFront;
  const accent = base.warmGlow;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${top}" />
        <stop offset="100%" stop-color="${bottom}" />
      </linearGradient>
    </defs>
    <rect width="800" height="600" fill="url(#sky)" />
    <circle cx="620" cy="130" r="52" fill="${accent}" opacity="0.85" />
    <path d="M0 440 Q220 360 440 430 T800 410 L800 600 L0 600 Z" fill="${hill}" />
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 28 * scale, 0, Math.PI * 2);
  ctx.arc(x + 26 * scale, y - 10 * scale, 34 * scale, 0, Math.PI * 2);
  ctx.arc(x + 58 * scale, y - 4 * scale, 26 * scale, 0, Math.PI * 2);
  ctx.arc(x + 76 * scale, y + 8 * scale, 20 * scale, 0, Math.PI * 2);
  ctx.arc(x - 22 * scale, y + 8 * scale, 20 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? radius : radius * 0.35;
    const angle = (i * Math.PI) / 4;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  leafColor: string,
  style: ArtStyleId
): void {
  ctx.save();
  // 나무 기둥
  ctx.fillStyle = '#7A543E';
  ctx.beginPath();
  ctx.roundRect(x - height * 0.06, y - height * 0.45, height * 0.12, height * 0.48, 6);
  ctx.fill();

  // 나뭇잎 수관
  if (style === 'paper-collage') {
    ctx.shadowColor = 'rgba(40, 28, 18, 0.18)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 5;
  }
  ctx.fillStyle = leafColor;
  ctx.beginPath();
  ctx.arc(x, y - height * 0.62, height * 0.28, 0, Math.PI * 2);
  ctx.arc(x - height * 0.18, y - height * 0.5, height * 0.2, 0, Math.PI * 2);
  ctx.arc(x + height * 0.18, y - height * 0.5, height * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  petalColor: string
): void {
  ctx.save();
  ctx.strokeStyle = '#5B8E64';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + size * 2.2);
  ctx.stroke();

  ctx.fillStyle = petalColor;
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * size * 0.7, y + Math.sin(a) * size * 0.7, size * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#FFE38E';
  ctx.beginPath();
  ctx.arc(x, y, size * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCottage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  isNight: boolean,
  glowColor: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // 굴뚝 연기
  ctx.fillStyle = 'rgba(255, 252, 245, 0.55)';
  ctx.beginPath();
  ctx.arc(38, -118, 9, 0, Math.PI * 2);
  ctx.arc(46, -135, 13, 0, Math.PI * 2);
  ctx.arc(58, -155, 16, 0, Math.PI * 2);
  ctx.fill();

  // 굴뚝
  ctx.fillStyle = '#A86454';
  ctx.fillRect(28, -104, 18, 36);

  // 집 본체
  ctx.fillStyle = '#FFF3DF';
  ctx.beginPath();
  ctx.roundRect(-64, -64, 128, 76, 8);
  ctx.fill();

  // 지붕
  ctx.fillStyle = '#C96F53';
  ctx.beginPath();
  ctx.moveTo(-78, -58);
  ctx.lineTo(0, -112);
  ctx.lineTo(78, -58);
  ctx.closePath();
  ctx.fill();

  // 문
  ctx.fillStyle = '#8B5A3C';
  ctx.beginPath();
  ctx.roundRect(-16, -24, 32, 36, [14, 14, 2, 2]);
  ctx.fill();

  // 따뜻한 창문 불빛
  if (isNight) {
    const glow = ctx.createRadialGradient(-38, -32, 4, -38, -32, 46);
    glow.addColorStop(0, glowColor);
    glow.addColorStop(1, 'rgba(255, 225, 148, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-38, -32, 46, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#FFE493';
  ctx.beginPath();
  ctx.roundRect(-48, -42, 20, 20, 4);
  ctx.roundRect(28, -42, 20, 20, 4);
  ctx.fill();

  ctx.strokeStyle = '#8B5A3C';
  ctx.lineWidth = 2;
  ctx.strokeRect(-48, -42, 20, 20);
  ctx.strokeRect(28, -42, 20, 20);
  ctx.restore();
}

function drawLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  glowColor: string
): void {
  ctx.save();
  const halo = ctx.createRadialGradient(x, y, 4, x, y, 55);
  halo.addColorStop(0, glowColor);
  halo.addColorStop(0.45, 'rgba(255, 225, 140, 0.35)');
  halo.addColorStop(1, 'rgba(255, 225, 140, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, 55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#53433B';
  ctx.fillRect(x - 10, y - 16, 20, 4);
  ctx.fillStyle = '#FFE79A';
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 12, 16, 22, 4);
  ctx.fill();
  ctx.strokeStyle = '#53433B';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

type CharacterKind = 'fox' | 'rabbit' | 'bear' | 'cat' | 'cloud-spirit' | 'child';

function detectCharacterKind(source: string): CharacterKind {
  if (hasAny(source, ['여우', 'fox'])) return 'fox';
  if (hasAny(source, ['토끼', 'rabbit', 'bunny'])) return 'rabbit';
  if (hasAny(source, ['곰', 'bear'])) return 'bear';
  if (hasAny(source, ['고양이', 'cat', 'kitten'])) return 'cat';
  if (hasAny(source, ['구름요정', '정령', '요정', 'spirit', 'fairy', 'cloud boy'])) {
    return 'cloud-spirit';
  }
  return 'child';
}

function drawCharacterSilhouette(
  ctx: CanvasRenderingContext2D,
  kind: CharacterKind,
  x: number,
  y: number,
  mainColor: string,
  subColor: string,
  accentColor: string
): void {
  ctx.save();
  ctx.translate(x, y);

  // 바닥 그림자
  ctx.fillStyle = 'rgba(40, 32, 26, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 36, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'fox') {
    // 풍성한 꼬리
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.ellipse(-34, -20, 26, 13, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = subColor;
    ctx.beginPath();
    ctx.arc(-50, -30, 9, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.ellipse(0, -26, 22, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    // 목도리
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(-18, -50, 36, 10, 5);
    ctx.fill();
    // 머리
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(4, -68, 22, 0, Math.PI * 2);
    ctx.fill();
    // 귀
    ctx.beginPath();
    ctx.moveTo(-12, -82);
    ctx.lineTo(-18, -108);
    ctx.lineTo(0, -88);
    ctx.moveTo(8, -88);
    ctx.lineTo(22, -108);
    ctx.lineTo(22, -80);
    ctx.fill();
    // 얼굴 볼터치 & 눈
    ctx.fillStyle = subColor;
    ctx.beginPath();
    ctx.ellipse(8, -62, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#332722';
    ctx.beginPath();
    ctx.arc(-2, -70, 2.5, 0, Math.PI * 2);
    ctx.arc(13, -70, 2.5, 0, Math.PI * 2);
    ctx.arc(9, -63, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'rabbit') {
    // 꼬리
    ctx.fillStyle = subColor;
    ctx.beginPath();
    ctx.arc(-22, -16, 10, 0, Math.PI * 2);
    ctx.fill();
    // 몸통
    ctx.fillStyle = '#FFF8F0';
    ctx.beginPath();
    ctx.ellipse(0, -26, 20, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    // 조끼
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(-16, -42, 32, 24, 10);
    ctx.fill();
    // 머리
    ctx.fillStyle = '#FFF8F0';
    ctx.beginPath();
    ctx.arc(2, -66, 20, 0, Math.PI * 2);
    ctx.fill();
    // 긴 귀
    ctx.beginPath();
    ctx.ellipse(-6, -102, 7, 22, -0.15, 0, Math.PI * 2);
    ctx.ellipse(10, -102, 7, 22, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F7B7C2';
    ctx.beginPath();
    ctx.ellipse(-6, -100, 3.5, 14, -0.15, 0, Math.PI * 2);
    ctx.ellipse(10, -100, 3.5, 14, 0.15, 0, Math.PI * 2);
    ctx.fill();
    // 눈
    ctx.fillStyle = '#332722';
    ctx.beginPath();
    ctx.arc(-4, -68, 2.5, 0, Math.PI * 2);
    ctx.arc(10, -68, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'bear') {
    ctx.fillStyle = '#A87452';
    ctx.beginPath();
    ctx.ellipse(0, -28, 26, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -70, 24, 0, Math.PI * 2);
    ctx.arc(-18, -90, 9, 0, Math.PI * 2);
    ctx.arc(18, -90, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = subColor;
    ctx.beginPath();
    ctx.ellipse(0, -63, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#332722';
    ctx.beginPath();
    ctx.arc(-8, -73, 2.5, 0, Math.PI * 2);
    ctx.arc(8, -73, 2.5, 0, Math.PI * 2);
    ctx.arc(0, -66, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'cat') {
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.quadraticCurveTo(-46, -24, -36, -54);
    ctx.stroke();

    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.ellipse(0, -26, 18, 28, 0, 0, Math.PI * 2);
    ctx.arc(2, -66, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14, -78);
    ctx.lineTo(-16, -98);
    ctx.lineTo(-2, -84);
    ctx.moveTo(6, -84);
    ctx.lineTo(18, -98);
    ctx.lineTo(18, -78);
    ctx.fill();
    ctx.fillStyle = '#332722';
    ctx.beginPath();
    ctx.arc(-4, -67, 2.5, 0, Math.PI * 2);
    ctx.arc(10, -67, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'cloud-spirit') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -52, 26, 0, Math.PI * 2);
    ctx.arc(-20, -44, 18, 0, Math.PI * 2);
    ctx.arc(20, -44, 18, 0, Math.PI * 2);
    ctx.arc(0, -24, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4A5068';
    ctx.beginPath();
    ctx.arc(-7, -52, 2.5, 0, Math.PI * 2);
    ctx.arc(7, -52, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F7B7C2';
    ctx.beginPath();
    ctx.arc(-13, -46, 4, 0, Math.PI * 2);
    ctx.arc(13, -46, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 따뜻한 망토를 두른 아이 실루엣
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.quadraticCurveTo(-18, -56, 0, -60);
    ctx.quadraticCurveTo(18, -56, 22, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FCE1CC';
    ctx.beginPath();
    ctx.arc(0, -72, 16, 0, Math.PI * 2);
    ctx.fill();

    // 모자/머리칼
    ctx.fillStyle = '#5D4338';
    ctx.beginPath();
    ctx.arc(0, -76, 17, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.ellipse(0, -88, 22, 6, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function applyStyleTexture(
  ctx: CanvasRenderingContext2D,
  style: ArtStyleId,
  width: number,
  height: number,
  rng: () => number,
  palette: StylePalette
): void {
  if (style === 'watercolor') {
    // 수채화 번짐 워시 & 물자국
    for (let i = 0; i < 18; i += 1) {
      const cx = rng() * width;
      const cy = rng() * height;
      const r = 50 + rng() * 110;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
      grad.addColorStop(0.82, 'rgba(255, 248, 238, 0.07)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'pastel') {
    // 부드러운 파스텔 쵸크 입자감
    ctx.save();
    for (let i = 0; i < 900; i += 1) {
      const px = rng() * width;
      const py = rng() * height;
      const r = 0.8 + rng() * 2.2;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,236,214,0.12)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (style === 'colored-pencil') {
    // 색연필 사선 해칭 질감
    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 0; i < 420; i += 1) {
      const x1 = rng() * width;
      const y1 = rng() * height;
      const len = 18 + rng() * 34;
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(255, 250, 240, 0.18)' : 'rgba(130, 105, 85, 0.08)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + len, y1 - len * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  } else if (style === 'paper-collage') {
    // 종이 결 섬유질과 컷아웃 층감
    ctx.save();
    for (let i = 0; i < 650; i += 1) {
      const px = rng() * width;
      const py = rng() * height;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(120,100,80,0.06)';
      ctx.fillRect(px, py, 2 + rng() * 4, 1.2);
    }
    ctx.restore();
  } else if (style === 'gouache') {
    // 구아슈 불투명 브러시 스트로크 터치
    ctx.save();
    for (let i = 0; i < 95; i += 1) {
      const x = rng() * width;
      const y = rng() * height;
      const w = 22 + rng() * 45;
      const h = 6 + rng() * 10;
      ctx.translate(x, y);
      ctx.rotate((rng() - 0.5) * 0.4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : `${palette.warmGlow}18`;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 4);
      ctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.restore();
  }

  // 따뜻한 동화책 종이 테두리 프레임
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 249, 238, 0.72)';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, width - 18, height - 18);
  ctx.strokeStyle = 'rgba(165, 132, 102, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, width - 36, height - 36);
  ctx.restore();
}

export function generateDemoIllustration(options: DemoIllustrationOptions): string {
  const { prompt, style, seedText, palette: customPalette } = options;

  if (typeof document === 'undefined') {
    return buildSsrFallbackSvg(style, customPalette);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return buildSsrFallbackSvg(style, customPalette);
  }

  const width = canvas.width;
  const height = canvas.height;
  const source = `${prompt} ${seedText}`.toLowerCase();
  const rng = createRng(hashSeed(`${style}|${seedText}|${prompt}`));
  const basePalette = STYLE_PALETTES[style];

  const isNight = hasAny(source, [
    '밤',
    '달',
    '별',
    '은하',
    '야경',
    '자장',
    'night',
    'moon',
    'star',
    'galaxy',
    'twilight',
    'sleep',
    'dream',
  ]);
  const isSunset =
    !isNight &&
    hasAny(source, ['노을', '석양', '저녁', '황혼', 'sunset', 'dusk', 'golden']);
  const hasClouds = hasAny(source, ['구름', '하늘', '바람', '무지개', 'cloud', 'sky', 'rainbow']);
  const hasForest = hasAny(source, [
    '숲',
    '나무',
    '꽃',
    '잎',
    '들판',
    '풀',
    '정원',
    'forest',
    'tree',
    'wood',
    'flower',
    'garden',
    'meadow',
  ]);
  const hasWater = hasAny(source, [
    '바다',
    '물결',
    '파도',
    '강',
    '호수',
    '연못',
    '비',
    'sea',
    'ocean',
    'wave',
    'river',
    'lake',
    'rain',
  ]);
  const hasHouse = hasAny(source, [
    '집',
    '창문',
    '등불',
    '랜턴',
    '촛불',
    '마을',
    '오두막',
    '성',
    'house',
    'home',
    'window',
    'lantern',
    'lamp',
    'cottage',
    'castle',
  ]);
  const hasRainbow = hasAny(source, ['무지개', 'rainbow']);

  // 1. 하늘 그라데이션 (customPalette 우선 적용)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.78);
  const topColor = customPalette?.[0] || (isNight ? basePalette.nightSkyTop : isSunset ? basePalette.sunsetSkyTop : basePalette.daySkyTop);
  const bottomColor = customPalette?.[1] || (isNight ? basePalette.nightSkyBottom : isSunset ? basePalette.sunsetSkyBottom : basePalette.daySkyBottom);
  skyGrad.addColorStop(0, topColor);
  skyGrad.addColorStop(1, bottomColor);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. 무지개 (옵션)
  if (hasRainbow) {
    const rainbowColors = ['#F4978E', '#F8AD9D', '#FFD166', '#95D5B2', '#90DBF4', '#CDB4DB'];
    rainbowColors.forEach((col, idx) => {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(400, 410, 290 - idx * 14, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  // 3. 달/별 또는 해
  if (isNight) {
    for (let i = 0; i < 36; i += 1) {
      drawStar(
        ctx,
        40 + rng() * (width - 80),
        35 + rng() * 250,
        2.5 + rng() * 5.5,
        '#FFF8D6',
        0.45 + rng() * 0.55
      );
    }
    const moonX = 590 + (rng() - 0.5) * 90;
    const moonY = 115 + (rng() - 0.5) * 30;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, 16, moonX, moonY, 96);
    moonHalo.addColorStop(0, 'rgba(255, 244, 186, 0.75)');
    moonHalo.addColorStop(1, 'rgba(255, 244, 186, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 96, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF5C0';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 42, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sunX = isSunset ? 400 + (rng() - 0.5) * 120 : 620 + (rng() - 0.5) * 80;
    const sunY = isSunset ? 250 : 112;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 110);
    sunHalo.addColorStop(0, 'rgba(255, 232, 150, 0.85)');
    sunHalo.addColorStop(1, 'rgba(255, 232, 150, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 110, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = basePalette.warmGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 구름
  if (hasClouds || !isNight) {
    const cloudColor = isNight ? '#90A2C9' : '#FFFFFF';
    const cloudAlpha = isNight ? 0.28 : 0.82;
    const count = hasClouds ? 5 : 3;
    for (let i = 0; i < count; i += 1) {
      drawCloud(
        ctx,
        75 + i * 155 + (rng() - 0.5) * 40,
        90 + rng() * 110,
        0.72 + rng() * 0.55,
        cloudColor,
        cloudAlpha
      );
    }
  }

  // 5. 배경 언덕 또는 바다
  const backHillColor = isNight ? '#344966' : customPalette?.[2] || basePalette.hillBack;
  const frontHillColor = isNight ? '#2B4159' : customPalette?.[3] || basePalette.hillFront;

  ctx.fillStyle = backHillColor;
  ctx.beginPath();
  ctx.moveTo(0, 385);
  ctx.quadraticCurveTo(220, 315, 450, 375);
  ctx.quadraticCurveTo(640, 420, 800, 345);
  ctx.lineTo(800, 600);
  ctx.lineTo(0, 600);
  ctx.closePath();
  ctx.fill();

  if (hasWater) {
    const waterGrad = ctx.createLinearGradient(0, 390, 0, 600);
    waterGrad.addColorStop(0, isNight ? '#2C5070' : basePalette.waterTop);
    waterGrad.addColorStop(1, isNight ? '#1B344D' : basePalette.waterBottom);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, 395, width, 205);

    // 반짝이는 물결
    ctx.save();
    ctx.strokeStyle = isNight ? 'rgba(255, 244, 194, 0.42)' : 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 3;
    for (let w = 0; w < 14; w += 1) {
      const wx = 55 + rng() * 640;
      const wy = 420 + rng() * 145;
      const len = 35 + rng() * 55;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + len * 0.5, wy - 6, wx + len, wy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 앞쪽 풀밭 언덕 (바다일 때는 해변/언덕 모서리)
  ctx.fillStyle = frontHillColor;
  ctx.beginPath();
  if (hasWater) {
    ctx.moveTo(0, 470);
    ctx.quadraticCurveTo(180, 445, 340, 520);
    ctx.quadraticCurveTo(460, 565, 580, 600);
    ctx.lineTo(0, 600);
  } else {
    ctx.moveTo(0, 450);
    ctx.quadraticCurveTo(210, 400, 430, 445);
    ctx.quadraticCurveTo(640, 488, 800, 420);
    ctx.lineTo(800, 600);
    ctx.lineTo(0, 600);
  }
  ctx.closePath();
  ctx.fill();

  // 6. 숲/나무/꽃
  if (hasForest || !hasWater) {
    const treeCount = hasForest ? 5 : 2;
    for (let i = 0; i < treeCount; i += 1) {
      const tx = i % 2 === 0 ? 75 + i * 52 : 695 - i * 38;
      const ty = 435 + rng() * 45;
      const treeH = 120 + rng() * 65;
      const leaf =
        basePalette.foliage[i % basePalette.foliage.length] || basePalette.hillFront;
      drawTree(ctx, tx, ty, treeH, isNight ? '#38615A' : leaf, style);
    }

    const flowerCount = hasForest ? 12 : 6;
    for (let i = 0; i < flowerCount; i += 1) {
      const fx = 60 + rng() * 680;
      const fy = 485 + rng() * 85;
      if (hasWater && fx > 420) continue;
      drawFlower(
        ctx,
        fx,
        fy,
        5 + rng() * 4,
        i % 2 === 0 ? basePalette.accent : '#FFF4E6'
      );
    }
  }

  // 7. 집/창문/등불
  if (hasHouse) {
    drawCottage(ctx, 565, 442, 0.96, isNight, basePalette.warmGlow);
    drawLantern(ctx, 422, 430, basePalette.warmGlow);
  } else if (isNight) {
    drawLantern(ctx, 445, 425, basePalette.warmGlow);
  }

  // 8. 캐릭터 실루엣
  const charKind = detectCharacterKind(source);
  const charX = hasHouse ? 315 : hasWater ? 225 : 375;
  const charY = hasWater ? 520 : 515;
  drawCharacterSilhouette(
    ctx,
    charKind,
    charX,
    charY,
    basePalette.characterMain,
    basePalette.characterSub,
    basePalette.accent
  );

  // 9. 반딧불/빛입자
  if (isNight || hasHouse || hasForest) {
    for (let i = 0; i < 16; i += 1) {
      const gx = 90 + rng() * 620;
      const gy = 260 + rng() * 270;
      const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, 12);
      glow.addColorStop(0, 'rgba(255, 240, 165, 0.92)');
      glow.addColorStop(1, 'rgba(255, 240, 165, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx, gy, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 10. 화풍별 질감 & 프레임
  applyStyleTexture(ctx, style, width, height, rng, basePalette);

  return canvas.toDataURL('image/png');
}
