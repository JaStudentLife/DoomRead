import React, { useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  Download,
  FlaskConical,
  Layers,
  ListOrdered,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AttentionMetrics,
  LadderRung,
  ReadingDocument,
  SparkHighlight,
} from '../types';
import { LADDER_ORDER, RUNG_SPECS } from '../lib/attentionLadder';

export type DrawerTab = 'library' | 'chapters' | 'sparks' | 'science';

interface LibraryAndInsightsSheetProps {
  initialTab: DrawerTab;
  library: ReadingDocument[];
  activeDoc: ReadingDocument;
  metrics: AttentionMetrics;
  sparks: SparkHighlight[];
  onSelectDoc: (docId: string) => void;
  onJumpToChapter: (chapterIdx: number) => void;
  onDeleteDoc: (docId: string) => void;
  onDeleteSpark: (sparkId: string) => void;
  onOpenUpload: () => void;
  onClose: () => void;
}

const SCIENCE_CITATIONS = [
  {
    authors: 'Gloria Mark (2023) · UC Irvine Workplace Studies',
    finding: 'Average sustained screen focus dropped from 2.5 minutes (2004) to ~47 seconds.',
    mechanic: '47s & 2m Bounded Wait-Timer Capsules + Zero-Friction Sidecar Access.',
  },
  {
    authors: 'Chiossi et al. (2023) · ACM CHI ’23',
    finding:
      'Short-form video feeds during brief breaks significantly degrade prospective memory (forgetting your intended task).',
    mechanic: 'Single-Thread Coherent Reading preserves your primary work goal buffer while you wait.',
  },
  {
    authors: 'Schneps et al. (2013, PLOS ONE) & Zorzi et al. (2012, PNAS)',
    finding:
      'Narrow short-line columns (+27% speed, >50% fewer backward eye skips) and expanded spacing relieve perceptual crowding.',
    mechanic: '420px Sidecar Column Geometry + One-Tap Airy Crowding-Relief Spacing.',
  },
  {
    authors: 'Snell (2024, Acta Psychologica)',
    finding:
      'Controlled trials proved half-word bolding ("Bionic Reading") offers no speed or comprehension gain.',
    mechanic: 'Clean whole-word optical typography segmented strictly at natural syntactic boundaries.',
  },
  {
    authors: 'Sonuga-Barke (2002, 2003) & Volkow et al. (2009, 2011)',
    finding:
      'ADHD delay aversion and lower mesolimbic D2/D3 signaling cause avoidance of dense walls of text and DMN mind-wandering.',
    mechanic: 'The 4-Rung Attention Ladder (Pulse 38w → Stride 88w → Flow 165w → Page 280w) + Auto-Wean.',
  },
  {
    authors: 'Altmann & Trafton (2002, Cognitive Science) & Lukoff et al. (ACM CHI)',
    finding:
      'Task resumption lag blocks returning to books; missing stopping cues in infinite feeds erode agency.',
    mechanic: '"Previously…" Ghost Context Trail above every card + Calm Wait-Timer Stopping Cues.',
  },
];

export const LibraryAndInsightsSheet: React.FC<LibraryAndInsightsSheetProps> = ({
  initialTab,
  library,
  activeDoc,
  metrics,
  sparks,
  onSelectDoc,
  onJumpToChapter,
  onDeleteDoc,
  onDeleteSpark,
  onOpenUpload,
  onClose,
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const computeDocProgress = (doc: ReadingDocument): number => {
    const allBlocks = doc.chapters.flatMap((c) => c.blocks);
    if (allBlocks.length <= 1) return 0;
    const idx = allBlocks.findIndex((b) => b.id === doc.anchorBlockId);
    if (idx <= 0) return 0;
    return Math.min(100, Math.round((idx / (allBlocks.length - 1)) * 100));
  };

  const exportSparksMarkdown = () => {
    if (sparks.length === 0) return;
    const lines = [
      '# DoomRead Sparks & Synthesis Notebook',
      '',
      `Exported ${new Date().toLocaleDateString()}`,
      '',
    ];
    sparks.forEach((s) => {
      lines.push(`## ${s.docTitle} — ${s.chapterTitle}`);
      lines.push(`> ${s.quote}`);
      if (s.reflection) {
        lines.push('', `**Takeaway:** ${s.reflection}`);
      }
      lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'doomread-sparks.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalRungWords = Math.max(
    1,
    Object.values(metrics.wordsByRung).reduce((a, b) => a + b, 0)
  );
  const minutesReclaimed = Math.max(
    0,
    Math.round((metrics.totalWordsRead / 210) * 10) / 10
  );

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Library, Chapters, Sparks, and Attention Insights"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel sheet-panel-tall glass-regular">
        <div className="sheet-grabber" aria-hidden="true" />
        <header className="sheet-header">
          <h2 className="sheet-title">
            {tab === 'library' && 'Library'}
            {tab === 'chapters' && 'Chapters'}
            {tab === 'sparks' && 'Saved Sparks'}
            {tab === 'science' && 'Attention & Science'}
          </h2>
          <div className="sheet-header-actions">
            {tab === 'library' && (
              <button
                type="button"
                className="btn-prominent btn-sm"
                onClick={onOpenUpload}
              >
                <Plus size={15} />
                <span>Add Reading</span>
              </button>
            )}
            {tab === 'sparks' && sparks.length > 0 && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={exportSparksMarkdown}
              >
                <Download size={14} />
                <span>Export Markdown</span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close Sheet"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="segmented-control" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'library'}
            className={`segment-btn ${tab === 'library' ? 'is-active' : ''}`}
            onClick={() => setTab('library')}
          >
            <BookMarked size={14} />
            <span>Books</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'chapters'}
            className={`segment-btn ${tab === 'chapters' ? 'is-active' : ''}`}
            onClick={() => setTab('chapters')}
          >
            <ListOrdered size={14} />
            <span>TOC</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sparks'}
            className={`segment-btn ${tab === 'sparks' ? 'is-active' : ''}`}
            onClick={() => setTab('sparks')}
          >
            <Sparkles size={14} />
            <span>Sparks ({sparks.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'science'}
            className={`segment-btn ${tab === 'science' ? 'is-active' : ''}`}
            onClick={() => setTab('science')}
          >
            <FlaskConical size={14} />
            <span>Focus</span>
          </button>
        </div>

        <div className="sheet-scroll-body">
          {tab === 'library' && (
            <div className="library-list">
              {library.map((doc) => {
                const pct = computeDocProgress(doc);
                const isCurrent = doc.id === activeDoc.id;
                const estMins = Math.max(1, Math.round(doc.totalWords / 215));
                return (
                  <div
                    key={doc.id}
                    className={`library-row ${isCurrent ? 'is-current' : ''}`}
                  >
                    <button
                      type="button"
                      className="library-row-main"
                      onClick={() => {
                        onSelectDoc(doc.id);
                        onClose();
                      }}
                    >
                      <div
                        className="book-spine-thumb"
                        style={
                          doc.coverDataUrl
                            ? undefined
                            : { backgroundColor: doc.coverAccent }
                        }
                        aria-hidden="true"
                      >
                        {doc.coverDataUrl ? (
                          <img src={doc.coverDataUrl} alt="" />
                        ) : (
                          <span className="spine-monogram">
                            {doc.title.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="library-row-info">
                        <div className="library-title-line">
                          <span className="library-doc-title">{doc.title}</span>
                          {isCurrent && (
                            <span className="status-pill">Reading</span>
                          )}
                        </div>
                        <span className="library-doc-author">{doc.author}</span>
                        <div className="library-meta-line">
                          <span className="format-badge">
                            {doc.format.toUpperCase()}
                          </span>
                          <span>
                            {doc.chapters.length}{' '}
                            {doc.chapters.length === 1 ? 'section' : 'chapters'}
                          </span>
                          <span>· {estMins} min</span>
                          <span>· {pct}%</span>
                        </div>
                      </div>
                    </button>

                    {library.length > 1 && (
                      <div className="library-row-end">
                        {confirmDeleteId === doc.id ? (
                          <div className="confirm-delete-group">
                            <button
                              type="button"
                              className="btn-danger-sm"
                              onClick={() => {
                                onDeleteDoc(doc.id);
                                setConfirmDeleteId(null);
                              }}
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              className="btn-ghost-sm"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn-sm"
                            onClick={() => setConfirmDeleteId(doc.id)}
                            aria-label={`Remove ${doc.title} from Library`}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'chapters' && (
            <div className="chapter-list">
              <div className="chapter-book-banner">
                <strong>{activeDoc.title}</strong>
                <span>{activeDoc.author}</span>
              </div>
              {activeDoc.chapters.map((ch) => {
                const isDone = activeDoc.completedChapterIndices.includes(
                  ch.index
                );
                const mins = Math.max(1, Math.round(ch.wordCount / 215));
                return (
                  <button
                    key={ch.index}
                    type="button"
                    className="chapter-row"
                    onClick={() => {
                      onJumpToChapter(ch.index);
                      onClose();
                    }}
                  >
                    <div className="chapter-row-text">
                      <span className="chapter-name">{ch.title}</span>
                      <span className="chapter-sub">
                        {ch.wordCount.toLocaleString()} words · ~{mins} min
                      </span>
                    </div>
                    {isDone && (
                      <CheckCircle2
                        size={17}
                        className="chapter-done-icon"
                        aria-label="Completed"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'sparks' && (
            <div className="sparks-list">
              {sparks.length === 0 ? (
                <div className="empty-state-card">
                  <Sparkles size={24} />
                  <h3>No Sparks Saved Yet</h3>
                  <p>
                    Tap the Spark button on any card (or press <kbd>H</kbd>) to
                    collect passages and chapter takeaways—turning passive scrolling into active recall.
                  </p>
                </div>
              ) : (
                sparks.map((spark) => (
                  <article key={spark.id} className="spark-item-card">
                    <div className="spark-item-header">
                      <div>
                        <span className="spark-doc-title">{spark.docTitle}</span>
                        <span className="spark-chapter-sub">
                          {' · '}
                          {spark.chapterTitle}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-btn-sm"
                        onClick={() => onDeleteSpark(spark.id)}
                        aria-label="Delete Spark"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <blockquote className="spark-quote">
                      “{spark.quote}”
                    </blockquote>
                    {spark.reflection && (
                      <p className="spark-reflection">
                        <strong>Takeaway:</strong> {spark.reflection}
                      </p>
                    )}
                  </article>
                ))
              )}
            </div>
          )}

          {tab === 'science' && (
            <div className="insights-container">
              <div className="metrics-grid">
                <div className="metric-tile">
                  <span className="metric-label">Scrolls Reclaimed</span>
                  <strong className="metric-value">
                    {metrics.scrollsReclaimed.toLocaleString()}
                  </strong>
                  <span className="metric-caption">
                    Short-form swipes replaced with coherent reading
                  </span>
                </div>
                <div className="metric-tile">
                  <span className="metric-label">Focus Reclaimed</span>
                  <strong className="metric-value">{minutesReclaimed}m</strong>
                  <span className="metric-caption">
                    {metrics.totalWordsRead.toLocaleString()} words ·{' '}
                    {metrics.waitSessionsCompleted} wait timers
                  </span>
                </div>
              </div>

              <div className="stamina-card">
                <div className="stamina-header">
                  <Layers size={15} />
                  <strong>Attention Ladder Distribution</strong>
                </div>
                <p className="stamina-sub">
                  Shame-free cumulative stamina—never resets to zero if you skip a day.
                </p>
                <div className="rung-bars">
                  {LADDER_ORDER.map((r: LadderRung) => {
                    const words = metrics.wordsByRung[r] || 0;
                    const pct =
                      metrics.totalWordsRead === 0
                        ? 0
                        : Math.round((words / totalRungWords) * 100);
                    return (
                      <div key={r} className="rung-bar-row">
                        <span className="rung-bar-name">
                          {RUNG_SPECS[r].label}
                        </span>
                        <div className="rung-bar-track">
                          <div
                            className="rung-bar-fill"
                            style={{ width: `${Math.max(pct, words > 0 ? 6 : 0)}%` }}
                          />
                        </div>
                        <span className="rung-bar-val">{words}w</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="science-digest-section">
                <h3 className="science-digest-heading">
                  Peer-Reviewed Research Powering DoomRead
                </h3>
                {SCIENCE_CITATIONS.map((c, idx) => (
                  <div key={idx} className="citation-card">
                    <strong className="citation-authors">{c.authors}</strong>
                    <p className="citation-finding">{c.finding}</p>
                    <p className="citation-mechanic">
                      <span>Built into DoomRead:</span> {c.mechanic}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
