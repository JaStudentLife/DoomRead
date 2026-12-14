import JSZip from 'jszip';
import type {
  BlockType,
  Chapter,
  ContentBlock,
  DocumentFormat,
  ReadingDocument,
} from '../types';
import { extractArticleNative } from './tauriBridge';

const COVER_ACCENTS = [
  '#0066CC',
  '#2E5E4E',
  '#6E479B',
  '#8C4A27',
  '#1F5F7A',
  '#3B4D6B',
];

function pickAccent(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return COVER_ACCENTS[Math.abs(hash) % COVER_ACCENTS.length];
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function resolveZipPath(baseFilePath: string, relativeHref: string): string {
  const cleanHref = decodeURIComponent(relativeHref.split('#')[0]);
  if (!cleanHref) return baseFilePath;
  const baseParts = baseFilePath.split('/').slice(0, -1);
  const relParts = cleanHref.split('/');
  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join('/');
}

function buildDocumentFromRawChapters(params: {
  title: string;
  author: string;
  format: DocumentFormat;
  sourceUrl?: string;
  coverDataUrl?: string;
  rawChapters: Array<{
    title: string;
    blocks: Array<{ type: BlockType; text: string }>;
  }>;
}): ReadingDocument {
  const docId = makeId('doc');
  const chapters: Chapter[] = [];
  let totalWords = 0;

  params.rawChapters.forEach((rawCh) => {
    const cleanedBlocks = rawCh.blocks
      .map((b) => ({
        type: b.type,
        text: b.text.replace(/\s+/g, ' ').trim(),
      }))
      .filter((b) => b.text.length > 0);

    if (cleanedBlocks.length === 0) return;

    const chapterIndex = chapters.length;
    let chWords = 0;
    const blocks: ContentBlock[] = cleanedBlocks.map((b, idx) => {
      const w = countWords(b.text);
      chWords += w;
      return {
        id: `${docId}_c${chapterIndex}_b${idx}`,
        type: b.type,
        text: b.text,
        chapterIndex,
      };
    });

    totalWords += chWords;
    chapters.push({
      index: chapterIndex,
      title: rawCh.title.trim() || `Chapter ${chapterIndex + 1}`,
      blocks,
      wordCount: chWords,
    });
  });

  if (chapters.length === 0) {
    throw new Error('No readable text content was found in this file.');
  }

  return {
    id: docId,
    title: params.title.trim() || 'Untitled Reading',
    author: params.author.trim() || 'Imported Document',
    format: params.format,
    sourceUrl: params.sourceUrl,
    coverAccent: pickAccent(params.title),
    coverDataUrl: params.coverDataUrl,
    addedAt: Date.now(),
    lastOpenedAt: Date.now(),
    totalWords,
    chapters,
    anchorBlockId: chapters[0].blocks[0].id,
    completedChapterIndices: [],
  };
}

/**
 * Parse EPUB (.epub) archive client-side using JSZip + DOMParser
 */
export async function parseEpubFile(file: File): Promise<ReadingDocument> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // 1. Locate OPF via META-INF/container.xml
  const containerXml = await zip.file('META-INF/container.xml')?.async('string');
  let opfPath = '';
  if (containerXml) {
    const containerDoc = parser.parseFromString(containerXml, 'application/xml');
    const rootfile = containerDoc.querySelector('rootfile');
    opfPath = rootfile?.getAttribute('full-path') || '';
  }
  if (!opfPath) {
    const fallbackOpf = Object.keys(zip.files).find((name) =>
      name.toLowerCase().endsWith('.opf')
    );
    if (!fallbackOpf) {
      throw new Error('Invalid EPUB file: missing package manifest (.opf).');
    }
    opfPath = fallbackOpf;
  }

  const opfContent = await zip.file(opfPath)?.async('string');
  if (!opfContent) {
    throw new Error('Unable to read EPUB package descriptor.');
  }
  const opfDoc = parser.parseFromString(opfContent, 'application/xml');

  const titleNode =
    opfDoc.getElementsByTagName('dc:title')[0] ||
    opfDoc.querySelector('title');
  const creatorNode =
    opfDoc.getElementsByTagName('dc:creator')[0] ||
    opfDoc.querySelector('creator');

  const bookTitle =
    titleNode?.textContent?.trim() || file.name.replace(/\.epub$/i, '');
  const bookAuthor = creatorNode?.textContent?.trim() || 'Unknown Author';

  // 2. Build manifest map
  const manifest = new Map<
    string,
    { href: string; mediaType: string; properties: string }
  >();
  Array.from(opfDoc.querySelectorAll('manifest > item')).forEach((item) => {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (id && href) {
      manifest.set(id, { href, mediaType, properties });
    }
  });

  // 3. Attempt to extract cover image
  let coverDataUrl: string | undefined;
  try {
    let coverItem = Array.from(manifest.values()).find((m) =>
      m.properties.split(/\s+/).includes('cover-image')
    );
    if (!coverItem) {
      const coverMeta = opfDoc.querySelector('meta[name="cover"]');
      const coverId = coverMeta?.getAttribute('content');
      if (coverId && manifest.has(coverId)) {
        coverItem = manifest.get(coverId);
      }
    }
    if (!coverItem) {
      coverItem = Array.from(manifest.values()).find(
        (m) =>
          m.mediaType.startsWith('image/') &&
          /cover/i.test(m.href)
      );
    }
    if (coverItem && coverItem.mediaType.startsWith('image/')) {
      const coverZipPath = resolveZipPath(opfPath, coverItem.href);
      const coverEntry =
        zip.file(coverZipPath) ||
        zip.file(
          Object.keys(zip.files).find(
            (k) => k.toLowerCase() === coverZipPath.toLowerCase()
          ) || ''
        );
      if (coverEntry) {
        const b64 = await coverEntry.async('base64');
        coverDataUrl = `data:${coverItem.mediaType};base64,${b64}`;
      }
    }
  } catch {
    // Cover is optional
  }

  // 4. Build TOC lookup map (zipPath -> label) from EPUB3 nav or NCX
  const tocLabels = new Map<string, string>();
  try {
    const navItem = Array.from(manifest.values()).find((m) =>
      m.properties.split(/\s+/).includes('nav')
    );
    if (navItem) {
      const navPath = resolveZipPath(opfPath, navItem.href);
      const navHtml = await zip.file(navPath)?.async('string');
      if (navHtml) {
        const navDoc = parser.parseFromString(navHtml, 'text/html');
        navDoc.querySelectorAll('nav a[href]').forEach((a) => {
          const href = a.getAttribute('href') || '';
          const label = (a.textContent || '').replace(/\s+/g, ' ').trim();
          if (href && label) {
            const targetPath = resolveZipPath(navPath, href);
            if (!tocLabels.has(targetPath)) tocLabels.set(targetPath, label);
          }
        });
      }
    }
    const ncxItem = Array.from(manifest.values()).find((m) =>
      m.mediaType.includes('dtbncx')
    );
    if (ncxItem && tocLabels.size === 0) {
      const ncxPath = resolveZipPath(opfPath, ncxItem.href);
      const ncxXml = await zip.file(ncxPath)?.async('string');
      if (ncxXml) {
        const ncxDoc = parser.parseFromString(ncxXml, 'application/xml');
        ncxDoc.querySelectorAll('navPoint').forEach((np) => {
          const label = np.querySelector('navLabel > text')?.textContent?.trim();
          const src = np.querySelector('content')?.getAttribute('src');
          if (label && src) {
            const targetPath = resolveZipPath(ncxPath, src);
            if (!tocLabels.has(targetPath)) tocLabels.set(targetPath, label);
          }
        });
      }
    }
  } catch {
    // Fallback to document headings
  }

  // 5. Walk spine in reading order
  const spineRefs = Array.from(opfDoc.querySelectorAll('spine > itemref'))
    .map((ref) => ref.getAttribute('idref') || '')
    .filter(Boolean);

  const rawChapters: Array<{
    title: string;
    blocks: Array<{ type: BlockType; text: string }>;
  }> = [];

  for (const idref of spineRefs) {
    const item = manifest.get(idref);
    if (!item) continue;
    const fullPath = resolveZipPath(opfPath, item.href);
    const zipEntry =
      zip.file(fullPath) ||
      zip.file(
        Object.keys(zip.files).find(
          (k) => k.toLowerCase() === fullPath.toLowerCase()
        ) || ''
      );
    if (!zipEntry) continue;

    const rawHtml = await zipEntry.async('string');
    const htmlDoc = parser.parseFromString(rawHtml, 'text/html');
    htmlDoc
      .querySelectorAll('script, style, nav, svg, noscript, aside[epub\\:type="footnote"]')
      .forEach((n) => n.remove());

    const blocks: Array<{ type: BlockType; text: string }> = [];
    let detectedHeading = tocLabels.get(fullPath) || '';

    const candidates = htmlDoc.body?.querySelectorAll(
      'h1, h2, h3, h4, p, blockquote, li'
    );

    if (candidates && candidates.length > 0) {
      candidates.forEach((el) => {
        // Skip nested duplicates (e.g. p inside blockquote or li)
        if (
          el.tagName.toLowerCase() === 'p' &&
          el.closest('blockquote, li')
        ) {
          return;
        }
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        const tag = el.tagName.toLowerCase();
        if (/^h[1-4]$/.test(tag)) {
          if (!detectedHeading) detectedHeading = text;
          blocks.push({ type: 'heading', text });
        } else if (tag === 'blockquote') {
          blocks.push({ type: 'quote', text });
        } else {
          blocks.push({ type: 'paragraph', text });
        }
      });
    } else if (htmlDoc.body) {
      const plain = (htmlDoc.body.textContent || '')
        .split(/\n{2,}/)
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter((s) => s.length > 15);
      plain.forEach((text) => blocks.push({ type: 'paragraph', text }));
    }

    const totalSectionWords = blocks.reduce((acc, b) => acc + countWords(b.text), 0);
    if (totalSectionWords < 12) continue; // skip blank title/copyright leaves with no prose

    // Merge tiny orphan fragments if no TOC title
    rawChapters.push({
      title:
        detectedHeading ||
        htmlDoc.title?.trim() ||
        `Section ${rawChapters.length + 1}`,
      blocks,
    });
  }

  return buildDocumentFromRawChapters({
    title: bookTitle,
    author: bookAuthor,
    format: 'epub',
    coverDataUrl,
    rawChapters,
  });
}

/**
 * Parse PDF (.pdf) client-side using pdfjs-dist with smart paragraph & heading reconstruction
 */
export async function parsePdfFile(file: File): Promise<ReadingDocument> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

  let metaTitle = '';
  let metaAuthor = '';
  try {
    const meta = await pdf.getMetadata();
    const info = meta?.info as Record<string, any> | undefined;
    if (info?.Title && typeof info.Title === 'string') metaTitle = info.Title.trim();
    if (info?.Author && typeof info.Author === 'string') metaAuthor = info.Author.trim();
  } catch {
    // ignore metadata errors
  }

  interface PdfLine {
    page: number;
    y: number;
    height: number;
    text: string;
  }

  const allLines: PdfLine[] = [];
  const heights: number[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const rowBuckets: Array<{ y: number; height: number; parts: Array<{ x: number; str: string }> }> = [];

    for (const item of content.items as any[]) {
      if (!item.str || !item.str.trim()) continue;
      const tx = item.transform || [12, 0, 0, 12, 0, 0];
      const fontHeight = Math.max(6, Math.round(Math.hypot(tx[0], tx[1]) * 10) / 10);
      const x = tx[4] || 0;
      const y = tx[5] || 0;

      heights.push(fontHeight);
      const existing = rowBuckets.find((r) => Math.abs(r.y - y) < fontHeight * 0.45);
      if (existing) {
        existing.parts.push({ x, str: item.str });
        existing.height = Math.max(existing.height, fontHeight);
      } else {
        rowBuckets.push({ y, height: fontHeight, parts: [{ x, str: item.str }] });
      }
    }

    rowBuckets.sort((a, b) => b.y - a.y); // top to bottom
    for (const row of rowBuckets) {
      row.parts.sort((a, b) => a.x - b.x);
      const lineText = row.parts
        .map((p) => p.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      // Skip bare page numbers
      if (/^\d{1,4}$/.test(lineText)) continue;
      if (lineText) {
        allLines.push({
          page: pageNum,
          y: row.y,
          height: row.height,
          text: lineText,
        });
      }
    }
  }

  if (allLines.length === 0) {
    throw new Error(
      'This PDF appears to contain scanned images rather than selectable text.'
    );
  }

  heights.sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 11;

  const blocksWithPage: Array<{ type: BlockType; text: string; page: number }> = [];
  let currentPara = '';
  let currentParaPage = 1;
  let prevLine: PdfLine | null = null;

  const flushPara = () => {
    const cleaned = currentPara.replace(/\s+/g, ' ').trim();
    if (cleaned) {
      blocksWithPage.push({
        type: 'paragraph',
        text: cleaned,
        page: currentParaPage,
      });
    }
    currentPara = '';
  };

  for (const line of allLines) {
    const isHeading =
      line.height >= medianHeight * 1.24 &&
      line.text.length >= 3 &&
      line.text.length <= 115 &&
      !/[.?!,;]$/.test(line.text);

    if (isHeading) {
      flushPara();
      blocksWithPage.push({
        type: 'heading',
        text: line.text,
        page: line.page,
      });
      prevLine = line;
      continue;
    }

    if (!currentPara) {
      currentPara = line.text;
      currentParaPage = line.page;
      prevLine = line;
      continue;
    }

    const samePage = prevLine && prevLine.page === line.page;
    const yGap =
      samePage && prevLine ? Math.abs(prevLine.y - line.y) : medianHeight * 1.3;
    const isNewParagraph =
      (samePage && yGap > medianHeight * 1.85) ||
      (/[.?!]["'”’)]?$/.test(currentPara) && samePage && yGap > medianHeight * 1.48);

    if (isNewParagraph) {
      flushPara();
      currentPara = line.text;
      currentParaPage = line.page;
    } else if (currentPara.endsWith('-') && /^[a-z]/.test(line.text)) {
      currentPara = currentPara.slice(0, -1) + line.text;
    } else {
      currentPara += ' ' + line.text;
    }

    prevLine = line;
  }
  flushPara();

  // Group into chapters either by detected headings or ~8-page segments
  const headingCount = blocksWithPage.filter((b) => b.type === 'heading').length;
  const rawChapters: Array<{
    title: string;
    blocks: Array<{ type: BlockType; text: string }>;
  }> = [];

  if (headingCount >= 2 && headingCount <= 60) {
    let activeChapter: {
      title: string;
      blocks: Array<{ type: BlockType; text: string }>;
    } = {
      title: 'Opening',
      blocks: [],
    };

    for (const blk of blocksWithPage) {
      if (blk.type === 'heading' && activeChapter.blocks.length >= 2) {
        rawChapters.push(activeChapter);
        activeChapter = {
          title: blk.text,
          blocks: [{ type: 'heading', text: blk.text }],
        };
      } else {
        if (blk.type === 'heading' && activeChapter.blocks.length === 0) {
          activeChapter.title = blk.text;
        }
        activeChapter.blocks.push({ type: blk.type, text: blk.text });
      }
    }
    if (activeChapter.blocks.length > 0) rawChapters.push(activeChapter);
  } else {
    const pagesPerChapter = 8;
    const buckets = new Map<number, Array<{ type: BlockType; text: string }>>();
    for (const blk of blocksWithPage) {
      const bucketIdx = Math.floor((blk.page - 1) / pagesPerChapter);
      if (!buckets.has(bucketIdx)) buckets.set(bucketIdx, []);
      buckets.get(bucketIdx)!.push({ type: blk.type, text: blk.text });
    }
    Array.from(buckets.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([idx, blocks]) => {
        const startP = idx * pagesPerChapter + 1;
        const endP = Math.min(pdf.numPages, (idx + 1) * pagesPerChapter);
        rawChapters.push({
          title:
            pdf.numPages <= pagesPerChapter
              ? metaTitle || file.name.replace(/\.pdf$/i, '')
              : `Pages ${startP}–${endP}`,
          blocks,
        });
      });
  }

  return buildDocumentFromRawChapters({
    title: metaTitle || file.name.replace(/\.pdf$/i, ''),
    author: metaAuthor || `PDF (${pdf.numPages} pages)`,
    format: 'pdf',
    rawChapters,
  });
}

/**
 * Parse Markdown, Plain Text, or HTML files / pasted text
 */
export function parseTextOrMarkdown(params: {
  rawText: string;
  fallbackTitle?: string;
  author?: string;
  format?: DocumentFormat;
  isHtml?: boolean;
}): ReadingDocument {
  const {
    rawText,
    fallbackTitle = 'Pasted Article',
    author = 'Personal Clipping',
    format = 'markdown',
    isHtml = false,
  } = params;

  if (isHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawText, 'text/html');
    doc.querySelectorAll('script, style, nav, footer').forEach((n) => n.remove());
    const docTitle = doc.title?.trim() || fallbackTitle;
    const blocks: Array<{ type: BlockType; text: string }> = [];
    doc.body
      ?.querySelectorAll('h1, h2, h3, h4, p, blockquote, li')
      .forEach((el) => {
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        const tag = el.tagName.toLowerCase();
        if (/^h[1-4]$/.test(tag)) blocks.push({ type: 'heading', text });
        else if (tag === 'blockquote') blocks.push({ type: 'quote', text });
        else blocks.push({ type: 'paragraph', text });
      });

    return buildDocumentFromRawChapters({
      title: docTitle,
      author,
      format: 'article',
      rawChapters: [{ title: docTitle, blocks }],
    });
  }

  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  const paragraphs = normalized.split(/\n{2,}/);

  let inferredTitle = fallbackTitle;
  const rawChapters: Array<{
    title: string;
    blocks: Array<{ type: BlockType; text: string }>;
  }> = [];

  let currentChapter: {
    title: string;
    blocks: Array<{ type: BlockType; text: string }>;
  } = {
    title: fallbackTitle,
    blocks: [],
  };

  paragraphs.forEach((chunk, index) => {
    const trimmed = chunk.trim();
    if (!trimmed) return;

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].replace(/[*_`]/g, '').trim();
      if (index === 0 && level === 1) {
        inferredTitle = headingText;
        currentChapter.title = headingText;
        return;
      }
      if (level <= 2 && currentChapter.blocks.length >= 2) {
        rawChapters.push(currentChapter);
        currentChapter = {
          title: headingText,
          blocks: [{ type: 'heading', text: headingText }],
        };
      } else {
        if (currentChapter.blocks.length === 0) currentChapter.title = headingText;
        currentChapter.blocks.push({ type: 'heading', text: headingText });
      }
      return;
    }

    if (trimmed.startsWith('>')) {
      const quoteText = trimmed
        .split('\n')
        .map((l) => l.replace(/^>\s?/, ''))
        .join(' ')
        .replace(/[*_`]/g, '')
        .trim();
      if (quoteText) currentChapter.blocks.push({ type: 'quote', text: quoteText });
      return;
    }

    const cleanMd = trimmed
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();

    if (index === 0 && cleanMd.length <= 90 && !/[.?!]$/.test(cleanMd) && paragraphs.length > 2) {
      inferredTitle = cleanMd;
      currentChapter.title = cleanMd;
      return;
    }

    if (cleanMd) {
      currentChapter.blocks.push({ type: 'paragraph', text: cleanMd });
    }
  });

  if (currentChapter.blocks.length > 0) {
    rawChapters.push(currentChapter);
  }

  return buildDocumentFromRawChapters({
    title: inferredTitle,
    author,
    format,
    rawChapters,
  });
}

/**
 * Extract readable article from URL using the native Rust HTTP & HTML extractor
 */
export async function importArticleFromUrl(url: string): Promise<ReadingDocument> {
  const trimmedUrl = url.trim();
  if (!/^https?:\/\//i.test(trimmedUrl)) {
    throw new Error('Enter a full URL starting with https:// or http://');
  }

  const data = await extractArticleNative(trimmedUrl);

  // Group into chapters if article has headings
  const rawChapters: Array<{
    title: string;
    blocks: Array<{ type: BlockType; text: string }>;
  }> = [];
  let active = {
    title: data.title,
    blocks: [] as Array<{ type: BlockType; text: string }>,
  };

  for (const blk of data.blocks) {
    if (blk.type === 'heading' && active.blocks.length >= 3) {
      rawChapters.push(active);
      active = { title: blk.text, blocks: [blk] };
    } else {
      active.blocks.push(blk);
    }
  }
  if (active.blocks.length > 0) rawChapters.push(active);

  return buildDocumentFromRawChapters({
    title: data.title,
    author: data.author || data.siteName || 'Web Article',
    format: 'article',
    sourceUrl: data.sourceUrl,
    rawChapters,
  });
}

export async function parseUploadedFile(file: File): Promise<ReadingDocument> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.epub')) {
    return parseEpubFile(file);
  }
  if (lower.endsWith('.pdf')) {
    return parsePdfFile(file);
  }
  const text = await file.text();
  const baseTitle = file.name.replace(/\.(md|markdown|txt|html|htm)$/i, '');
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return parseTextOrMarkdown({
      rawText: text,
      fallbackTitle: baseTitle,
      author: 'HTML Article',
      isHtml: true,
    });
  }
  return parseTextOrMarkdown({
    rawText: text,
    fallbackTitle: baseTitle,
    author: lower.endsWith('.md') ? 'Markdown Note' : 'Imported Book',
    format: 'markdown',
  });
}
