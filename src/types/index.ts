export type AgeGroup = 'toddler' | 'kindergarten' | 'elementary';

export type ArtStyleId =
  | 'watercolor'
  | 'pastel'
  | 'colored-pencil'
  | 'paper-collage'
  | 'gouache';

export type AIProviderMode = 'demo' | 'gemini' | 'openai';

export type NavTab =
  | 'home'
  | 'academy'
  | 'studio'
  | 'workshop'
  | 'world'
  | 'library';

export type VoicePresetId = 'gentle-mom' | 'bright-child' | 'calm-narrator';

export type ThemeId = 'paper' | 'blossom' | 'moonlight';

export interface StoryPage {
  id: string;
  pageNumber: number;
  text: string;
  sceneDescription: string;
  imagePrompt: string;
  imageUrl?: string;
  /** true면 AI 그림이 아니라 앱이 임시로 넣은 스케치 */
  isSketch?: boolean;
  /** true면 이 쪽 글에 AI가 쓰거나 고친 문장이 들어 있음 (투고 전 확인용) */
  aiAssisted?: boolean;
  /** AI 초안 글 (내 글로 다시 쓸 때 옆에 두고 보는 참고용) */
  referenceText?: string;
  narrationNote: string;
  illustrationStyle?: ArtStyleId;
}

export interface StoryBook {
  id: string;
  title: string;
  subtitle: string;
  authorName: string;
  ageGroup: AgeGroup;
  artStyle: ArtStyleId;
  theme: string;
  moral: string;
  seriesName?: string;
  seriesOrder?: number;
  characterIds: string[];
  worldIds: string[];
  characterBiblePrompt: string;
  coverImageUrl?: string;
  dedication?: string;
  pages: StoryPage[];
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface CharacterCard {
  id: string;
  name: string;
  role: string;
  ageOrSpecies: string;
  personality: string[];
  flaw: string;
  desire: string;
  catchphrase: string;
  visualTraitsKo: string;
  visualTraitsEn: string;
  portraitUrl?: string;
  linkedSeries?: string;
  createdAt: string;
}

export interface WorldCard {
  id: string;
  name: string;
  seasonOrTime: string;
  visualCue: string;
  soundCue: string;
  scentCue: string;
  magicRule: string;
  colorPalette: string[];
  description: string;
  createdAt: string;
}

export interface LessonSection {
  heading: string;
  body: string;
  tip?: string;
}

export interface LessonBeforeAfter {
  context: string;
  before: string;
  after: string;
  reason: string;
}

export interface Lesson {
  id: string;
  stage: 1 | 2 | 3 | 4 | 5;
  stageTitle: string;
  order: number;
  title: string;
  subtitle: string;
  track: 'all' | 'picture-book' | 'chapter-story';
  durationMinutes: number;
  summary: string;
  sections: LessonSection[];
  ageComparison: {
    toddler: string;
    elementary: string;
  };
  /** 연령 팁 두 칸의 제목을 강마다 바꿀 때 (없으면 영유아/초등 저학년) */
  ageLabels?: {
    toddler: string;
    elementary: string;
  };
  /** true면 'AI로 예시 그림책 만들기' 단추를 숨김 (실무 강의) */
  hideStudioSeed?: boolean;
  beforeAfter: LessonBeforeAfter;
  editorSecret: string;
  practiceTitle: string;
  practicePrompt: string;
  practicePlaceholder: string;
  sampleAnswer: string;
  demoCoachFeedback: string;
}

export interface LessonProgress {
  lessonId: string;
  completed: boolean;
  practiceText: string;
  lastFeedback?: string;
  updatedAt: string;
}

export interface CoachingRubricScores {
  ageFit: number; // 1~5
  rhythm: number; // 1~5
  visualVividness: number; // 1~5
  emotionalWarmth: number; // 1~5
  pageTurning: number; // 1~5
}

export interface CoachingFeedback {
  overallComment: string;
  scores: CoachingRubricScores;
  strengths: string[];
  improvements: string[];
  rewriteSuggestion: string;
  encouragement: string;
  generatedBy: AIProviderMode;
}

export interface SentenceAnalysis {
  text: string;
  charCount: number;
  isTooLong: boolean;
  suggestion?: string;
}

export interface RhythmReport {
  ageGroup: AgeGroup;
  totalChars: number;
  sentenceCount: number;
  avgCharsPerSentence: number;
  recommendedMaxChars: number;
  estimatedReadSeconds: number;
  sentences: SentenceAnalysis[];
  detectedMimeticWords: string[];
  hasRepetitionRhythm: boolean;
  summaryMessage: string;
  scoreLabel: '아주 좋아요' | '조금 다듬어요' | '숨 고르기가 필요해요';
}

export interface ArtStylePreset {
  id: ArtStyleId;
  nameKo: string;
  shortDesc: string;
  recommendedFor: string;
  palette: string[];
  promptPrefix: string;
  promptSuffix: string;
  previewImage: string;
}

export interface ExpressionItem {
  word: string;
  meaning: string;
  example: string;
  category: 'sound' | 'motion' | 'light' | 'emotion' | 'nature';
}

export interface SpeechVerbItem {
  verb: string;
  nuance: string;
  example: string;
}

export interface ChecklistItem {
  id: string;
  title: string;
  description: string;
  ageHint: string;
}

export interface AuthorSettings {
  authorName: string;
  defaultAgeGroup: AgeGroup;
  defaultArtStyle: ArtStyleId;
  provider: AIProviderMode;
  geminiApiKey: string;
  geminiUseFamilyProxy: boolean;
  familyPin: string;
  familyProxyBaseUrl: string;
  geminiTextModel: string;
  geminiImageModel: string;
  openaiApiKey: string;
  openaiTextModel: string;
  openaiImageModel: string;
  ttsRate: number;
  ttsVoicePreset: VoicePresetId;
  theme: ThemeId;
}

export interface AuthorBadge {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  icon: string;
}

export interface AtelierState {
  books: StoryBook[];
  characters: CharacterCard[];
  worlds: WorldCard[];
  lessonProgress: Record<string, LessonProgress>;
  settings: AuthorSettings;
}

export interface StoryGenerationInput {
  topic: string;
  ageGroup: AgeGroup;
  artStyle: ArtStyleId;
  mood: string;
  moral: string;
  pageCount: number;
  selectedCharacters: CharacterCard[];
  selectedWorlds: WorldCard[];
  previousBook?: StoryBook;
  authorName: string;
}

export interface StudioSeedDraft {
  topic?: string;
  ageGroup?: AgeGroup;
  artStyle?: ArtStyleId;
  characterIds?: string[];
  worldIds?: string[];
  previousBookId?: string;
}
