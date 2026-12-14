export type BlockType = 'heading' | 'paragraph' | 'quote';

export interface ContentBlock {
  id: string;
  type: BlockType;
  text: string;
  chapterIndex: number;
}

export interface Chapter {
  index: number;
  title: string;
  blocks: ContentBlock[];
  wordCount: number;
}

export type DocumentFormat = 'epub' | 'pdf' | 'article' | 'markdown' | 'starter';

export interface ReadingDocument {
  id: string;
  title: string;
  author: string;
  format: DocumentFormat;
  sourceUrl?: string;
  coverAccent: string;
  coverDataUrl?: string;
  addedAt: number;
  lastOpenedAt: number;
  totalWords: number;
  chapters: Chapter[];
  /** Stored progress by global block index so switching Ladder rungs preserves exact spot */
  anchorBlockId: string;
  completedChapterIndices: number[];
}

export type LadderRung = 'pulse' | 'stride' | 'flow' | 'page';

export interface ReadingCard {
  id: string;
  cardIndex: number;
  chapterIndex: number;
  chapterTitle: string;
  blocks: Array<{
    blockId: string;
    type: BlockType;
    text: string;
    sentences: string[];
  }>;
  sentences: string[];
  wordCount: number;
  estimatedSeconds: number;
  firstBlockId: string;
  isChapterEnd: boolean;
}

export interface SparkHighlight {
  id: string;
  docId: string;
  docTitle: string;
  chapterTitle: string;
  quote: string;
  reflection?: string;
  isSynthesis?: boolean;
  createdAt: number;
}

export type PaperStock = 'auto' | 'paper' | 'vellum' | 'quiet';
export type TypefaceChoice = 'serif' | 'sans' | 'rounded';
export type DockMode = 'right' | 'left' | 'compact' | 'studio';

export interface ReaderSettings {
  rung: LadderRung;
  autoWean: boolean;
  fontSizePx: number;
  typeface: TypefaceChoice;
  airySpacing: boolean;
  sentenceSpotlight: boolean;
  pacerEnabled: boolean;
  pacerWpm: number;
  paperStock: PaperStock;
  soundTicks: boolean;
}

export interface AttentionMetrics {
  totalWordsRead: number;
  scrollsReclaimed: number;
  cardsCompleted: number;
  waitSessionsCompleted: number;
  wordsByRung: Record<LadderRung, number>;
  recentDaysActive: string[];
}

export interface DesktopState {
  isNativeTauri: boolean;
  dockMode: DockMode;
  alwaysOnTop: boolean;
}
