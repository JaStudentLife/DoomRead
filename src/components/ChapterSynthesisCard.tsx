import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';

interface ChapterSynthesisCardProps {
  chapterTitle: string;
  chapterIndex: number;
  totalChapters: number;
  chapterWords: number;
  hasNextChapter: boolean;
  onSaveTakeaway: (takeaway: string) => void;
  onContinue: () => void;
}

export const ChapterSynthesisCard: React.FC<ChapterSynthesisCardProps> = ({
  chapterTitle,
  chapterIndex,
  totalChapters,
  chapterWords,
  hasNextChapter,
  onSaveTakeaway,
  onContinue,
}) => {
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  const scrolls = Math.max(1, Math.round(chapterWords / 38));

  const handleSaveAndContinue = () => {
    if (note.trim() && !saved) {
      onSaveTakeaway(note.trim());
      setSaved(true);
    }
    onContinue();
  };

  return (
    <div className="reading-card synthesis-card" role="region" aria-label="Chapter Completed">
      <div className="synthesis-badge-row">
        <span className="synthesis-pill">
          <CheckCircle2 size={14} />
          <span>
            Section {chapterIndex + 1} of {totalChapters} Complete
          </span>
        </span>
        <span className="synthesis-reclaimed">
          +{scrolls} scrolls reclaimed
        </span>
      </div>

      <h2 className="synthesis-heading">{chapterTitle}</h2>
      <p className="synthesis-desc">
        Brief active recall strengthens memory encoding by over 50% (Roediger &amp;
        Karpicke, 2006). Jot one phrase worth keeping—or glide right on.
      </p>

      <label htmlFor="synthesis-note-input" className="sr-only">
        Optional one-sentence takeaway
      </label>
      <textarea
        id="synthesis-note-input"
        rows={2}
        className="apple-textarea synthesis-input"
        placeholder="Optional: One idea worth remembering from this section…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <div className="synthesis-actions">
        {note.trim() && !saved && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              onSaveTakeaway(note.trim());
              setSaved(true);
            }}
          >
            <Sparkles size={15} />
            <span>Save Spark</span>
          </button>
        )}
        <button
          type="button"
          className="btn-prominent"
          onClick={handleSaveAndContinue}
        >
          <span>
            {hasNextChapter ? 'Next Section' : 'Back to Library'}
          </span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
