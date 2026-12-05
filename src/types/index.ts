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
  | 'library'
  | 'submissions';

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
  /** 그림책 구도 (5단계 구도 회의) */
  composition?: PageComposition;
  /** 그림 종류: 러프(더미북 시안) / 완성 */
  imageKind?: 'rough' | 'final';
}

// --- 그림책 완성 길잡이 (7단계) ---
export type JourneyStepId = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type ExpertRole = 'editor' | 'artDirector' | 'planner';

/** 쪽마다 정하는 그림 구도 */
export interface PageComposition {
  /** 가까이(인물 얼굴·손) / 중간 / 멀리(배경 전체) */
  shot: 'close' | 'medium' | 'wide' | '';
  /** 글이 들어갈 자리 */
  textPlace: 'top' | 'bottom' | 'left' | 'right' | 'apart' | '';
  /** 이 쪽을 넘길 때 궁금해지는 순간인가 */
  pageTurn: boolean;
  /** 그림이 글과 다르게(글에 없는 것을) 보여 줄 이야기 */
  imageStory: string;
}

/** 전문가가 짚은 고칠 점 하나 (원문 인용 → 문제 → 이유 → 방향 → 예시) */
export interface ExpertPoint {
  quote: string;
  problem: string;
  why: string;
  suggestion: string;
  example: string;
}

export interface ExpertOpinion {
  role: ExpertRole;
  score: number; // 1~5
  /** 한 줄 평 */
  verdict: string;
  /** 자세한 총평 (3~5문장) */
  overview: string;
  /** 좋은 점 (원문 인용 포함) */
  strengths: string[];
  /** 고칠 점 (자세히) */
  points: ExpertPoint[];
}

/** 문장 단위 첨삭(빨간펜) 하나 */
export interface LineEditItem {
  id: string;
  pageId: string;
  pageNumber: number;
  /** 원고에 있는 그대로의 문장(구절) */
  original: string;
  revised: string;
  reason: string;
  category: '맞춤법' | '띄어쓰기' | '문장 길이' | '반복' | '아이 눈높이' | '표현' | '시점·시제' | '기타';
  status: 'open' | 'applied' | 'skipped';
}

export interface LineEditSet {
  id: string;
  createdAt: string;
  /** 첨삭 총평 */
  summary: string;
  items: LineEditItem[];
  generatedBy: AIProviderMode;
}

/** 전문가 합평 기록 */
export interface ExpertReview {
  id: string;
  createdAt: string;
  /** 원고 합평(2단계) / 더미북 합평(6단계) */
  round: 'manuscript' | 'dummy';
  opinions: ExpertOpinion[];
  /** 세 사람이 같이 말한 것 */
  agreed: string;
  /** 고칠 일 목록 */
  todo: { id: string; text: string; done: boolean }[];
  generatedBy: AIProviderMode;
}

/** 판매 점검 기록 */
export interface MarketCheck {
  id: string;
  createdAt: string;
  /** 1부 끝(글 원고) / 7단계(완성) */
  stage: 'manuscript' | 'final';
  targetReader: string;
  oneLiner: string;
  difference: string;
  titleIdeas: string[];
  coverIdea: string;
  risks: string[];
  generatedBy: AIProviderMode;
}

/** 한 권의 책이 7단계 중 어디까지 왔는지와 단계별 결과 */
export interface BookJourney {
  current: JourneyStepId;
  done: JourneyStepId[];
  /** 단계별 마지막 저장 시각 (키: '1'~'7') */
  savedAt: Record<string, string>;
  reviews: ExpertReview[];
  /** 문장 단위 첨삭 (최근 것이 앞) */
  lineEdits: LineEditSet[];
  marketChecks: MarketCheck[];
  /** 한 줄 소개 */
  oneLiner: string;
  /** 투고 전 AI 규정을 확인했는가 */
  aiRuleChecked: boolean;
  /** 완성 그림을 그릴 쪽 id */
  finalPageIds: string[];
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
  /** 투고 원고 정보 (기획 의도·줄거리·작가 소개 등) */
  submission?: SubmissionInfo;
  /** 저장해 둔 판본 (글만, 최근 것이 앞) */
  versions?: BookVersion[];
  /** 졸업 작품 노트에서 옮겨 온 설계 메모 */
  outlineNote?: string;
  /** 그림책 완성 길잡이 (7단계) 기록 */
  journey?: BookJourney;
}

export type SubmissionMode = 'publisher' | 'contest';
export type SubmissionCategory = 'picture-book' | 'short-story';

export interface SubmissionInfo {
  /** publisher = 출판사 투고(이름 넣음), contest = 공모전 익명 응모(이름 뺌) */
  mode: SubmissionMode;
  /** 그림책 글 / 단편동화 */
  category: SubmissionCategory;
  realName: string;
  penName: string;
  contact: string;
  intent: string;
  synopsis: string;
  authorBio: string;
}

export interface BookVersion {
  id: string;
  savedAt: string;
  label: string;
  title: string;
  pages: { pageNumber: number; text: string }[];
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
  /** 검색용 낱말 (기본 도감 카드) */
  tags?: string[];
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
  /** 검색용 낱말 (기본 도감 카드) */
  tags?: string[];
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

export type LessonStage = 1 | 2 | 3 | 4 | 5 | 6;

export interface Lesson {
  id: string;
  stage: LessonStage;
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
  /** 실습 뒤 스스로 확인할 질문 3개 */
  selfChecks?: string[];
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

/** 강의마다 따로 두는 기록 (점검표 체크, 다시 쓰기 이력) — localStorage */
export interface LessonNote {
  checks: boolean[];
  /** 다시 쓰기 전 글 (오래된 것이 앞, 최대 3개) */
  revisions: { text: string; savedAt: string }[];
}

/** 졸업 작품 노트: 강의 실습을 한 작품으로 모은다 */
export interface GraduationNote {
  title: string;
  entries: Record<string, { text: string; addedAt: string }>;
  transferredBookId?: string;
}

/** 오늘의 10분 쓰기 기록 */
export interface DailyEntry {
  id: string;
  /** YYYY-MM-DD (이 기기 시간 기준) */
  date: string;
  kind: 'prompt' | 'copy';
  prompt: string;
  text: string;
  createdAt: string;
}

export type SubmissionStatus =
  | 'preparing'
  | 'submitted'
  | 'waiting'
  | 'accepted'
  | 'rejected';

/** 투고 기록장 한 줄 */
export interface SubmissionRecord {
  id: string;
  bookId?: string;
  bookTitle: string;
  target: string;
  kind: SubmissionMode;
  status: SubmissionStatus;
  deadline?: string;
  submittedAt?: string;
  resultDate?: string;
  guidelines: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/** 글쓰기 연습장 — 평가 기준 8가지 (그림책 글용) */
export type PracticeCriterion =
  | 'opening'
  | 'childEye'
  | 'agency'
  | 'showing'
  | 'leaveToArt'
  | 'rhythm'
  | 'pageTurn'
  | 'ending';

/** 점수 대신 세 단계: 아직 / 거의 / 좋아요 */
export type PracticeLevel = 'notyet' | 'almost' | 'good';

export interface PracticeMark {
  criterion: PracticeCriterion;
  level: PracticeLevel;
  note: string;
}

/** AI는 다시 써 주지 않고, 밑줄과 질문만 한다 */
export interface PracticeUnderline {
  quote: string;
  question: string;
}

export interface PracticeFeedback {
  createdAt: string;
  marks: PracticeMark[];
  underlines: PracticeUnderline[];
  praise: string;
  nextFocus: string;
  generatedBy: AIProviderMode;
}

/** 초고·2고·3고 중 하나 */
export interface PracticeDraft {
  text: string;
  savedAt: string;
  selfMarks: Partial<Record<PracticeCriterion, PracticeLevel>>;
  feedback?: PracticeFeedback;
}

export interface PracticePiece {
  id: string;
  exerciseId: string;
  title: string;
  drafts: PracticeDraft[];
  createdAt: string;
  updatedAt: string;
  finished?: boolean;
  sentToBookId?: string;
}

export interface WritingExtras {
  lessonNotes: Record<string, LessonNote>;
  graduation: GraduationNote;
  daily: DailyEntry[];
  submissions: SubmissionRecord[];
  practice: PracticePiece[];
}

export interface ManuscriptDiagnosisItem {
  key: string;
  label: string;
  score: number; // 1~5
  comment: string;
}

export interface ManuscriptDiagnosis {
  summary: string;
  topPriority: string;
  items: ManuscriptDiagnosisItem[];
  generatedBy: AIProviderMode;
  createdAt: string;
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
  /** 새 버전에서 더한 쓰기 기록 (예전 백업에는 없음) */
  extras?: WritingExtras;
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
