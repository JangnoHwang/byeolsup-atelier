import type { AgeGroup, ArtStylePreset } from '../types';

export const ART_STYLE_PRESETS: ArtStylePreset[] = [
  {
    id: 'watercolor',
    nameKo: '따뜻한 투명 수채화',
    shortDesc:
      '물감이 종이 결에 번지듯 맑고 포근한 빛감을 담아내는 정통 동화 수채화입니다. 밤하늘이나 꿈결 같은 장면에 특히 잘 어울립니다.',
    recommendedFor: '영유아 그림책(만 2~4세) · 잠자리 동화 · 서정적 모험',
    palette: ['#F9E7B2', '#F4B6C2', '#A8D0E6', '#7B8CDE', '#3D405B'],
    promptPrefix:
      'Warm luminous children’s picture book illustration in soft transparent watercolor and delicate ink wash on cold-pressed cotton paper, gentle wet-on-wet color bleeding, airy negative space,',
    promptSuffix:
      'hand-painted storybook aesthetic, tender dreamy lighting, soft rounded edges, cozy emotional warmth, no text, no watermark',
    previewImage: '/illustrations/style-watercolor.png',
  },
  {
    id: 'pastel',
    nameKo: '포근한 오일·분필 파스텔',
    shortDesc:
      '부드러운 분필과 크리미한 오일 파스텔이 어우러져 손끝의 온기가 그대로 느껴지는 화풍입니다. 포근한 집안 풍경과 가족 이야기를 따뜻하게 감싸 줍니다.',
    recommendedFor: '유아 그림책(만 4~6세) · 가족 일상 동화 · 계절 이야기',
    palette: ['#FFF1D6', '#F7B267', '#F28482', '#84A59D', '#5C4742'],
    promptPrefix:
      'Cozy whimsical children’s book illustration in soft chalk pastel and creamy oil pastel on textured cream paper, velvety smudged strokes, warm golden sunlight,',
    promptSuffix:
      'tactile hand-drawn grain, comforting nostalgic atmosphere, rich gentle shadows, expressive storybook charm, no text, no watermark',
    previewImage: '/illustrations/style-pastel.png',
  },
  {
    id: 'colored-pencil',
    nameKo: '다정한 색연필 스케치',
    shortDesc:
      '사각사각 연필 선의 생동감과 섬세한 해칭 질감이 살아 있는 화풍입니다. 소품이 아기자기하고 표정이 생생한 모험 이야기에 생기를 불어넣습니다.',
    recommendedFor: '초등 저학년 동화(만 7~9세) · 상상 모험 · 비밀 친구 이야기',
    palette: ['#FFF8E7', '#FFD166', '#EF476F', '#06D6A0', '#26547C'],
    promptPrefix:
      'Charming children’s storybook illustration in delicate colored pencil and fine graphite sketch on warm ivory sketchbook paper, expressive cross-hatching, lively crisp details,',
    promptSuffix:
      'playful hand-crafted pencil texture, whimsical character proportions, clear storytelling composition, gentle natural light, no text, no watermark',
    previewImage: '/illustrations/style-colored-pencil.png',
  },
  {
    id: 'paper-collage',
    nameKo: '손맛 나는 종이 콜라주',
    shortDesc:
      '알록달록한 색지와 한지를 가위로 오려 겹겹이 붙인 듯 입체감이 돋보이는 화풍입니다. 화면 구석구석을 손가락으로 짚어 보며 읽는 재미가 있습니다.',
    recommendedFor: '영유아~유아 그림책(만 2~6세) · 동물 우화 · 놀이 동화',
    palette: ['#FAF3DD', '#FFA69E', '#FF686B', '#68B0AB', '#4A7C59'],
    promptPrefix:
      'Playful cut-paper collage picture book illustration inspired by hand-torn textured craft paper, patterned washi paper layers, subtle paper-cut drop shadows,',
    promptSuffix:
      'tactile layered depth, crisp silhouette shapes, joyful folk-art warmth, clean handcrafted editorial look, no text, no watermark',
    previewImage: '/illustrations/style-paper-collage.png',
  },
  {
    id: 'gouache',
    nameKo: '선명하고 포근한 구아슈',
    shortDesc:
      '불투명 수채 물감 특유의 매트하고 포근한 발색으로, 낮의 햇살도 밤의 별빛도 또렷하고 사랑스럽게 담아내는 현대 그림책의 인기 화풍입니다.',
    recommendedFor: '전 연령 그림책(만 2~9세) · 판타지 동화 · 명랑한 모험',
    palette: ['#FDE2B8', '#E07A5F', '#81B29A', '#3D405B', '#F2CC8F'],
    promptPrefix:
      'Richly colored modern picture book illustration painted in matte gouache, opaque velvety brushstrokes, bold harmonious shapes, lively foliage and glowing accents,',
    promptSuffix:
      'classic gallery-quality children’s book art, balanced vibrant palette, warm storytelling light, smooth matte finish, no text, no watermark',
    previewImage: '/illustrations/style-gouache.png',
  },
];

export interface AgeGroupMetaItem {
  label: string;
  range: string;
  defaultPages: number;
  maxCharsPerSentence: number;
  description: string;
  writingTip: string;
}

export const AGE_GROUP_META: Record<AgeGroup, AgeGroupMetaItem> = {
  toddler: {
    label: '영유아 그림책',
    range: '만 2~4세',
    defaultPages: 6,
    maxCharsPerSentence: 25,
    description:
      '짧고 다정한 문장과 반복되는 리듬, 통통 튀는 의성어·의태어로 아이가 소리 내어 따라 말하기 좋은 그림책입니다.',
    writingTip:
      '한 문장은 숨 한 번에 읽을 길이(25자 이하)로 쓰고, "폴짝폴짝", "사르르" 같은 감각적인 말과 반복 후렴구를 넣어 보세요.',
  },
  kindergarten: {
    label: '유아 그림책',
    range: '만 4~6세',
    defaultPages: 8,
    maxCharsPerSentence: 35,
    description:
      '호기심을 자극하는 작은 사건과 다정한 대화, 감정의 흔들림이 고스란히 담긴 그림책으로, 공감과 상상력을 키워 줍니다.',
    writingTip:
      '인물이 느끼는 기쁨·망설임·용기를 말과 행동으로 보여 주세요. 다음 장을 넘기고 싶어지는 궁금증을 페이지 끝에 살짝 심어 두면 좋아요. 한 문장은 35자 이하가 읽기 편해요.',
  },
  elementary: {
    label: '초등 저학년 창작 동화',
    range: '만 7~9세',
    defaultPages: 10,
    maxCharsPerSentence: 50,
    description:
      '기승전결이 또렷한 모험과 인물의 성장이 어우러진 창작 동화입니다. 생생한 비유와 재치 있는 대사가 읽는 즐거움을 더합니다.',
    writingTip:
      '주인공의 작은 결점과 간절한 바람이 사건을 통해 어떻게 빛나는지 그려 보세요. 시각·청각·후각 묘사를 섞으면 장면이 영화처럼 살아납니다. 한 문장은 50자 이하로 맞춰 보세요.',
  },
};
