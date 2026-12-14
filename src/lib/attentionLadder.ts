import type {
  BlockType,
  LadderRung,
  ReadingCard,
  ReadingDocument,
} from '../types';
import { countWords } from './parsers';

export interface RungSpec {
  id: LadderRung;
  label: string;
  shortDesc: string;
  scienceNote: string;
  targetWords: number;
  maxWords: number;
  allowMidParagraphSplit: boolean;
}

export const RUNG_SPECS: Record<LadderRung, RungSpec> = {
  pulse: {
    id: 'pulse',
    label: 'Pulse',
    shortDesc: '~38 words · 1–2 sentences',
    scienceNote:
      'Matches the low initiation threshold of a social post (Sonuga-Barke delay-aversion bridge). Ideal for 30s–2m waits.',
    targetWords: 38,
    maxWords: 58,
    allowMidParagraphSplit: true,
  },
  stride: {
    id: 'stride',
    label: 'Stride',
    shortDesc: '~88 words · Full thought',
    scienceNote:
      'Cohesive paragraph units that train working-memory continuity across clauses without wall-of-text crowding.',
    targetWords: 88,
    maxWords: 125,
    allowMidParagraphSplit: true,
  },
  flow: {
    id: 'flow',
    label: 'Flow',
    shortDesc: '~165 words · Connected passage',
    scienceNote:
      'Multi-paragraph synthesis zone that strengthens prefrontal goal maintenance and suppresses DMN mind-wandering.',
    targetWords: 165,
    maxWords: 215,
    allowMidParagraphSplit: false,
  },
  page: {
    id: 'page',
    label: 'Page',
    shortDesc: '~280 words · Editorial spread',
    scienceNote:
      'Full sustained book-page endurance while preserving narrow-column crowding relief (Schneps et al., 2013).',
    targetWords: 280,
    maxWords: 350,
    allowMidParagraphSplit: false,
  },
};

export const LADDER_ORDER: LadderRung[] = ['pulse', 'stride', 'flow', 'page'];

export function getNextRung(current: LadderRung): LadderRung | null {
  const idx = LADDER_ORDER.indexOf(current);
  if (idx < 0 || idx >= LADDER_ORDER.length - 1) return null;
  return LADDER_ORDER[idx + 1];
}

/**
 * Splits prose into natural sentences while avoiding false breaks on common abbreviations (Dr., Mr., e.g., i.e., Fig., p., al., etc.)
 */
export function splitIntoSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const seg = new Intl.Segmenter('en', { granularity: 'sentence' });
      const parts = Array.from(seg.segment(cleaned))
        .map((s) => s.segment.trim())
        .filter(Boolean);
      if (parts.length > 0) return parts;
    } catch {
      // Fallback regex below
    }
  }

  const protectedText = cleaned.replace(
    /\b(Dr|Mr|Mrs|Ms|Prof|vs|etc|al|Fig|No|Vol|pp|e\.g|i\.e)\.\s/gi,
    '$1\u0000 '
  );

  return protectedText
    .split(/(?<=[.?!]["'”’)]?)\s+/)
    .map((s) => s.replace(/\u0000/g, '.').trim())
    .filter(Boolean);
}

/**
 * Converts a ReadingDocument into kinetic ReadingCards tailored to the active Attention Ladder rung.
 */
export function buildCardsForDocument(
  doc: ReadingDocument,
  rung: LadderRung
): ReadingCard[] {
  const spec = RUNG_SPECS[rung];
  const cards: ReadingCard[] = [];

  for (const chapter of doc.chapters) {
    const chapterCardsStart = cards.length;
    let pendingBlocks: Array<{
      blockId: string;
      type: BlockType;
      text: string;
      sentences: string[];
    }> = [];
    let pendingWords = 0;

    const flushCard = () => {
      if (pendingBlocks.length === 0) return;
      const allSentences = pendingBlocks.flatMap((b) => b.sentences);
      const wc = pendingWords;
      const cardIndex = cards.length;
      cards.push({
        id: `${doc.id}_${rung}_${cardIndex}`,
        cardIndex,
        chapterIndex: chapter.index,
        chapterTitle: chapter.title,
        blocks: pendingBlocks,
        sentences: allSentences,
        wordCount: wc,
        estimatedSeconds: Math.max(4, Math.round((wc / 215) * 60)),
        firstBlockId: pendingBlocks[0].blockId,
        isChapterEnd: false,
      });
      pendingBlocks = [];
      pendingWords = 0;
    };

    for (const block of chapter.blocks) {
      const blockWords = countWords(block.text);

      if (block.type === 'heading') {
        // Headings attach to the upcoming prose card rather than trailing at the bottom of a finished card
        if (pendingWords > 0 && pendingBlocks.some((b) => b.type !== 'heading')) {
          flushCard();
        }
        pendingBlocks.push({
          blockId: block.id,
          type: 'heading',
          text: block.text,
          sentences: [block.text],
        });
        pendingWords += blockWords;
        continue;
      }

      const sentences = splitIntoSentences(block.text);

      // If paragraph fits inside remaining card budget, add whole block
      if (
        pendingWords + blockWords <= spec.maxWords &&
        (pendingWords < spec.targetWords ||
          pendingBlocks.every((b) => b.type === 'heading'))
      ) {
        pendingBlocks.push({
          blockId: block.id,
          type: block.type,
          text: block.text,
          sentences,
        });
        pendingWords += blockWords;
        if (pendingWords >= spec.targetWords) {
          flushCard();
        }
        continue;
      }

      // If mid-paragraph splitting is enabled (Pulse & Stride) or a single paragraph is huge
      if (spec.allowMidParagraphSplit || blockWords > spec.maxWords) {
        let sliceSentences: string[] = [];
        let sliceWords = 0;

        for (const sentence of sentences) {
          const sw = countWords(sentence);
          if (
            pendingWords + sliceWords + sw > spec.maxWords &&
            (pendingWords + sliceWords >= Math.round(spec.targetWords * 0.55) ||
              sliceSentences.length > 0)
          ) {
            if (sliceSentences.length > 0) {
              pendingBlocks.push({
                blockId: block.id,
                type: block.type,
                text: sliceSentences.join(' '),
                sentences: sliceSentences,
              });
              pendingWords += sliceWords;
              sliceSentences = [];
              sliceWords = 0;
            }
            flushCard();
          }
          sliceSentences.push(sentence);
          sliceWords += sw;

          if (pendingWords + sliceWords >= spec.targetWords) {
            pendingBlocks.push({
              blockId: block.id,
              type: block.type,
              text: sliceSentences.join(' '),
              sentences: sliceSentences,
            });
            pendingWords += sliceWords;
            sliceSentences = [];
            sliceWords = 0;
            flushCard();
          }
        }

        if (sliceSentences.length > 0) {
          pendingBlocks.push({
            blockId: block.id,
            type: block.type,
            text: sliceSentences.join(' '),
            sentences: sliceSentences,
          });
          pendingWords += sliceWords;
        }
      } else {
        // Flush current card first, then start fresh with this paragraph
        flushCard();
        pendingBlocks.push({
          blockId: block.id,
          type: block.type,
          text: block.text,
          sentences,
        });
        pendingWords += blockWords;
        if (pendingWords >= spec.targetWords) {
          flushCard();
        }
      }
    }

    flushCard();

    if (cards.length > chapterCardsStart) {
      cards[cards.length - 1].isChapterEnd = true;
    }
  }

  return cards;
}

/**
 * Finds the card matching a saved anchorBlockId when switching rungs or reopening a book
 */
export function findCardIndexForAnchor(
  cards: ReadingCard[],
  anchorBlockId: string
): number {
  if (!anchorBlockId || cards.length === 0) return 0;
  const exact = cards.findIndex((c) =>
    c.blocks.some((b) => b.blockId === anchorBlockId)
  );
  return exact >= 0 ? exact : 0;
}
