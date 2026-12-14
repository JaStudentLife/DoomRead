import React, { useRef, useState } from 'react';
import {
  FileText,
  Globe,
  ClipboardPaste,
  Upload,
  X,
  Loader2,
  BookOpen,
} from 'lucide-react';
import type { ReadingDocument } from '../types';
import {
  importArticleFromUrl,
  parseTextOrMarkdown,
  parseUploadedFile,
} from '../lib/parsers';

interface UploadSheetProps {
  onClose: () => void;
  onImported: (doc: ReadingDocument) => void;
}

type ImportTab = 'file' | 'url' | 'paste';

export const UploadSheet: React.FC<UploadSheetProps> = ({
  onClose,
  onImported,
}) => {
  const [tab, setTab] = useState<ImportTab>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteAuthor, setPasteAuthor] = useState('');
  const [pasteBody, setPasteBody] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setErrorMsg(null);
    setLoadingMsg(`Extracting chapters from "${file.name}"…`);
    try {
      const doc = await parseUploadedFile(file);
      onImported(doc);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Could not read that file. Supported formats: EPUB, PDF, Markdown, TXT, and HTML.'
      );
    } finally {
      setLoadingMsg(null);
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setErrorMsg(null);
    setLoadingMsg('Fetching and stripping clutter from article…');
    try {
      const doc = await importArticleFromUrl(urlInput);
      onImported(doc);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Unable to fetch that URL directly. Copy the article text and use Paste Text instead.'
      );
    } finally {
      setLoadingMsg(null);
    }
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pasteBody.trim().length < 30) {
      setErrorMsg('Paste at least a couple of sentences to create a reading card.');
      return;
    }
    setErrorMsg(null);
    try {
      const doc = parseTextOrMarkdown({
        rawText: pasteBody,
        fallbackTitle: pasteTitle.trim() || 'Clipped Article',
        author: pasteAuthor.trim() || 'Personal Clipping',
        format: 'article',
      });
      onImported(doc);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to parse pasted text.');
    }
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel glass-regular">
        <div className="sheet-grabber" aria-hidden="true" />
        <header className="sheet-header">
          <div>
            <h2 id="upload-sheet-title" className="sheet-title">
              Add Book or Article
            </h2>
            <p className="sheet-subtitle">
              Import your own reading to replace feed scrolling during micro-waits.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close Add Book or Article"
          >
            <X size={18} />
          </button>
        </header>

        <div className="segmented-control" role="tablist" aria-label="Import source">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'file'}
            className={`segment-btn ${tab === 'file' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('file');
              setErrorMsg(null);
            }}
          >
            <BookOpen size={15} />
            <span>Book File</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'url'}
            className={`segment-btn ${tab === 'url' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('url');
              setErrorMsg(null);
            }}
          >
            <Globe size={15} />
            <span>Article URL</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'paste'}
            className={`segment-btn ${tab === 'paste' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('paste');
              setErrorMsg(null);
            }}
          >
            <ClipboardPaste size={15} />
            <span>Paste Text</span>
          </button>
        </div>

        <div className="sheet-body">
          {errorMsg && (
            <div className="inline-feedback is-error" role="alert">
              {errorMsg}
            </div>
          )}

          {loadingMsg ? (
            <div className="upload-loading-box" aria-live="polite">
              <Loader2 size={24} className="spin-icon" />
              <p>{loadingMsg}</p>
            </div>
          ) : tab === 'file' ? (
            <div
              className={`dropzone-card ${isDragging ? 'is-dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label="Choose or drop an EPUB, PDF, Markdown, TXT, or HTML file"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".epub,.pdf,.md,.markdown,.txt,.html,.htm"
                className="sr-only"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <div className="dropzone-icon-wrap">
                <Upload size={22} />
              </div>
              <p className="dropzone-headline">
                Drop an EPUB, PDF, or Markdown File
              </p>
              <p className="dropzone-caption">
                Or click to browse from your computer. All books stay 100% private in local storage and automatically segment into Attention Ladder cards.
              </p>
              <div className="format-pills" aria-hidden="true">
                <span className="format-pill">EPUB</span>
                <span className="format-pill">PDF</span>
                <span className="format-pill">Markdown</span>
                <span className="format-pill">TXT / HTML</span>
              </div>
            </div>
          ) : tab === 'url' ? (
            <form onSubmit={handleUrlSubmit} className="import-form">
              <label className="field-label" htmlFor="article-url-input">
                Web Article or Essay Link
              </label>
              <input
                id="article-url-input"
                type="url"
                required
                placeholder="https://paulgraham.com/greatwork.html"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="apple-input"
                autoFocus
              />
              <p className="field-hint">
                DoomRead strips ads, sidebars, and popups using Mozilla Readability, turning any long-form essay into calm micro-cards.
              </p>
              <div className="form-actions">
                <button type="submit" className="btn-prominent">
                  Extract Article
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handlePasteSubmit} className="import-form">
              <div className="field-row-2">
                <div>
                  <label className="field-label" htmlFor="paste-title-input">
                    Title (Optional)
                  </label>
                  <input
                    id="paste-title-input"
                    type="text"
                    placeholder="Essay or chapter title"
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    className="apple-input"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="paste-author-input">
                    Author / Source
                  </label>
                  <input
                    id="paste-author-input"
                    type="text"
                    placeholder="Author name"
                    value={pasteAuthor}
                    onChange={(e) => setPasteAuthor(e.target.value)}
                    className="apple-input"
                  />
                </div>
              </div>

              <label className="field-label" htmlFor="paste-body-input">
                Article, Essay, or Study Notes
              </label>
              <textarea
                id="paste-body-input"
                rows={7}
                required
                placeholder="Paste any article, research paper section, newsletter, or book excerpt here…"
                value={pasteBody}
                onChange={(e) => setPasteBody(e.target.value)}
                className="apple-textarea"
              />
              <div className="form-actions">
                <button type="submit" className="btn-prominent">
                  <FileText size={16} />
                  <span>Create Reading Deck</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
