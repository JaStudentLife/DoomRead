import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  BookOpen,
  Clock,
  PanelLeft,
  PanelRight,
  Pin,
  Plus,
  Sparkles,
  Type,
} from 'lucide-react';
import type {
  AttentionMetrics,
  DesktopState,
  DockMode,
  LadderRung,
  ReaderSettings,
  ReadingDocument,
  SparkHighlight,
} from './types';
import {
  buildCardsForDocument,
  findCardIndexForAnchor,
  getNextRung,
  RUNG_SPECS,
} from './lib/attentionLadder';
import {
  DEFAULT_METRICS,
  DEFAULT_SETTINGS,
  loadAppState,
  saveActiveDocId,
  saveLibrary,
  saveMetrics,
  saveSettings,
  saveSparks,
} from './lib/storage';
import { parseUploadedFile } from './lib/parsers';
import {
  playCardTick,
  playSparkChime,
  playStoppingCueBell,
} from './lib/sound';
import {
  getSidecarState,
  hideToTray,
  isTauriRuntime,
  onNativeMenuCommand,
  onSidecarStateChanged,
  quitDoomRead,
  setAlwaysOnTop,
  setDockMode,
} from './lib/tauriBridge';
import { UploadSheet } from './components/UploadSheet';
import { TypographyPopover } from './components/TypographyPopover';
import {
  type DrawerTab,
  LibraryAndInsightsSheet,
} from './components/LibraryAndInsightsSheet';
import {
  formatTimer,
  WaitTimerPopover,
} from './components/WaitTimerPopover';
import { ChapterSynthesisCard } from './components/ChapterSynthesisCard';
import { SidecarWindowPopover } from './components/SidecarWindowPopover';

export const App: React.FC = () => {
  const [hydrated, setHydrated] = useState(false);
  const [library, setLibrary] = useState<ReadingDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string>('');
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [metrics, setMetrics] = useState<AttentionMetrics>(DEFAULT_METRICS);
  const [sparks, setSparks] = useState<SparkHighlight[]>([]);

  // Card navigation state
  const [cardIndex, setCardIndex] = useState(0);
  const [spotlightSentenceIdx, setSpotlightSentenceIdx] = useState(0);
  const [showChapterSynthesis, setShowChapterSynthesis] = useState(false);
  const [transitionDir, setTransitionDir] = useState<'next' | 'prev'>('next');

  // Auto-wean scaffolding tracking
  const steadyStreakRef = useRef(0);
  const cardEnteredAtRef = useRef(Date.now());
  const [weanToast, setWeanToast] = useState<{
    from: LadderRung;
    to: LadderRung;
  } | null>(null);

  // Overlays & popovers
  const [showUpload, setShowUpload] = useState(false);
  const [showTypography, setShowTypography] = useState(false);
  const [showWaitPopover, setShowWaitPopover] = useState(false);
  const [showWindowPopover, setShowWindowPopover] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab | null>(null);
  const [windowDragOver, setWindowDragOver] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Wait-Timer bounded session state
  const [waitTotalSec, setWaitTotalSec] = useState<number | null>(null);
  const [waitRemainingSec, setWaitRemainingSec] = useState(0);
  const [waitSessionScrolls, setWaitSessionScrolls] = useState(0);
  const [stoppingCueBanner, setStoppingCueBanner] = useState<{
    durationSec: number;
    scrolls: number;
  } | null>(null);

  // Gentle cadence pacer progress (0..100)
  const [pacerPct, setPacerPct] = useState(0);

  // Native Rust Tauri sidecar state
  const [desktop, setDesktop] = useState<DesktopState>({
    isNativeTauri: isTauriRuntime(),
    dockMode: 'right',
    alwaysOnTop: true,
  });

  // Hydrate stored state from native %APPDATA% Rust store
  useEffect(() => {
    loadAppState().then((loaded) => {
      setLibrary(loaded.library);
      setActiveDocId(loaded.activeDocId);
      setSettings(loaded.settings);
      setMetrics(loaded.metrics);
      setSparks(loaded.sparks);
      setHydrated(true);
    });
  }, []);

  // Subscribe to native Rust sidecar state events
  useEffect(() => {
    getSidecarState().then(setDesktop).catch(() => {});
    let unlisten: (() => void) | null = null;
    onSidecarStateChanged(setDesktop).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const activeDoc = useMemo(() => {
    return library.find((d) => d.id === activeDocId) || library[0] || null;
  }, [library, activeDocId]);

  const cards = useMemo(() => {
    if (!activeDoc) return [];
    return buildCardsForDocument(activeDoc, settings.rung);
  }, [activeDoc, settings.rung]);

  // Sync cardIndex when active document or rung changes
  const lastSyncedKeyRef = useRef('');
  useEffect(() => {
    if (!activeDoc || cards.length === 0) return;
    const syncKey = `${activeDoc.id}::${settings.rung}`;
    if (lastSyncedKeyRef.current !== syncKey) {
      lastSyncedKeyRef.current = syncKey;
      const idx = findCardIndexForAnchor(cards, activeDoc.anchorBlockId);
      setCardIndex(idx);
      setSpotlightSentenceIdx(0);
      setShowChapterSynthesis(false);
      cardEnteredAtRef.current = Date.now();
    }
  }, [activeDoc, cards, settings.rung]);

  const currentCard = cards[cardIndex] || cards[0] || null;
  const prevCard = cardIndex > 0 ? cards[cardIndex - 1] : null;
  const nextCard = cardIndex < cards.length - 1 ? cards[cardIndex + 1] : null;

  const persistAnchor = useCallback(
    (targetIdx: number, markCompletedChapterIdx?: number) => {
      if (!activeDoc || !cards[targetIdx]) return;
      const anchor = cards[targetIdx].firstBlockId;
      setLibrary((prev) => {
        const updated = prev.map((doc) => {
          if (doc.id !== activeDoc.id) return doc;
          const nextCompleted =
            markCompletedChapterIdx !== undefined &&
            !doc.completedChapterIndices.includes(markCompletedChapterIdx)
              ? [...doc.completedChapterIndices, markCompletedChapterIdx]
              : doc.completedChapterIndices;
          return {
            ...doc,
            anchorBlockId: anchor,
            lastOpenedAt: Date.now(),
            completedChapterIndices: nextCompleted,
          };
        });
        saveLibrary(updated);
        return updated;
      });
    },
    [activeDoc, cards]
  );

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const id = window.setTimeout(() => setStatusNotice(null), 2800);
    return () => window.clearTimeout(id);
  }, [statusNotice]);

  // Wait timer countdown tick
  useEffect(() => {
    if (waitTotalSec === null) return;
    const interval = window.setInterval(() => {
      setWaitRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setStoppingCueBanner({
            durationSec: waitTotalSec,
            scrolls: Math.max(1, waitSessionScrolls),
          });
          setWaitTotalSec(null);
          playStoppingCueBell(settings.soundTicks);
          setMetrics((m) => {
            const nextM = {
              ...m,
              waitSessionsCompleted: m.waitSessionsCompleted + 1,
            };
            saveMetrics(nextM);
            return nextM;
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [waitTotalSec, waitSessionScrolls, settings.soundTicks]);

  // Gentle cadence pacer animation
  useEffect(() => {
    if (!settings.pacerEnabled || !currentCard || showChapterSynthesis) {
      setPacerPct(0);
      return;
    }
    setPacerPct(0);
    const durationMs = Math.max(
      2500,
      (currentCard.wordCount / Math.max(120, settings.pacerWpm)) * 60_000
    );
    const started = performance.now();
    let rafId = 0;
    const frame = (now: number) => {
      const pct = Math.min(100, ((now - started) / durationMs) * 100);
      setPacerPct(pct);
      if (pct < 100) {
        rafId = requestAnimationFrame(frame);
      }
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [
    settings.pacerEnabled,
    settings.pacerWpm,
    currentCard,
    showChapterSynthesis,
  ]);

  const recordCardCompletion = useCallback(
    (completedCardWords: number) => {
      const elapsedSec = (Date.now() - cardEnteredAtRef.current) / 1000;
      const plausibleRead = elapsedSec >= 1.6;

      if (plausibleRead) {
        const addedScrolls = Math.max(1, Math.round(completedCardWords / 38));
        if (waitTotalSec !== null) {
          setWaitSessionScrolls((s) => s + addedScrolls);
        }

        const today = new Date().toISOString().slice(0, 10);
        setMetrics((prev) => {
          const nextDays = prev.recentDaysActive.includes(today)
            ? prev.recentDaysActive
            : [...prev.recentDaysActive.slice(-29), today];
          const next: AttentionMetrics = {
            totalWordsRead: prev.totalWordsRead + completedCardWords,
            scrollsReclaimed: prev.scrollsReclaimed + addedScrolls,
            cardsCompleted: prev.cardsCompleted + 1,
            waitSessionsCompleted: prev.waitSessionsCompleted,
            wordsByRung: {
              ...prev.wordsByRung,
              [settings.rung]:
                (prev.wordsByRung[settings.rung] || 0) + completedCardWords,
            },
            recentDaysActive: nextDays,
          };
          saveMetrics(next);
          return next;
        });

        if (settings.autoWean && elapsedSec <= 180) {
          steadyStreakRef.current += 1;
          const threshold =
            settings.rung === 'pulse'
              ? 6
              : settings.rung === 'stride'
              ? 8
              : 10;
          if (steadyStreakRef.current >= threshold) {
            const nextRung = getNextRung(settings.rung);
            if (nextRung) {
              steadyStreakRef.current = 0;
              const fromRung = settings.rung;
              updateSettings({ rung: nextRung });
              setWeanToast({ from: fromRung, to: nextRung });
              playSparkChime(settings.soundTicks);
            }
          }
        }
      }
      cardEnteredAtRef.current = Date.now();
    },
    [settings.autoWean, settings.rung, settings.soundTicks, updateSettings, waitTotalSec]
  );

  const stepForward = useCallback(() => {
    if (!currentCard) return;

    if (
      settings.sentenceSpotlight &&
      !showChapterSynthesis &&
      spotlightSentenceIdx < currentCard.sentences.length - 1
    ) {
      setSpotlightSentenceIdx((s) => s + 1);
      playCardTick(settings.soundTicks);
      return;
    }

    if (currentCard.isChapterEnd && !showChapterSynthesis) {
      recordCardCompletion(currentCard.wordCount);
      persistAnchor(cardIndex, currentCard.chapterIndex);
      setShowChapterSynthesis(true);
      playSparkChime(settings.soundTicks);
      return;
    }

    if (showChapterSynthesis) {
      setShowChapterSynthesis(false);
      if (cardIndex < cards.length - 1) {
        const nextIdx = cardIndex + 1;
        setTransitionDir('next');
        setCardIndex(nextIdx);
        setSpotlightSentenceIdx(0);
        persistAnchor(nextIdx);
        cardEnteredAtRef.current = Date.now();
      } else {
        setDrawerTab('library');
      }
      return;
    }

    if (cardIndex < cards.length - 1) {
      recordCardCompletion(currentCard.wordCount);
      const nextIdx = cardIndex + 1;
      setTransitionDir('next');
      setCardIndex(nextIdx);
      setSpotlightSentenceIdx(0);
      persistAnchor(nextIdx);
      playCardTick(settings.soundTicks);
    }
  }, [
    cardIndex,
    cards.length,
    currentCard,
    persistAnchor,
    recordCardCompletion,
    settings.sentenceSpotlight,
    settings.soundTicks,
    showChapterSynthesis,
    spotlightSentenceIdx,
  ]);

  const stepBackward = useCallback(() => {
    if (showChapterSynthesis) {
      setShowChapterSynthesis(false);
      return;
    }
    if (settings.sentenceSpotlight && spotlightSentenceIdx > 0) {
      setSpotlightSentenceIdx((s) => s - 1);
      playCardTick(settings.soundTicks);
      return;
    }
    if (cardIndex > 0) {
      const prevIdx = cardIndex - 1;
      setTransitionDir('prev');
      setCardIndex(prevIdx);
      setSpotlightSentenceIdx(0);
      persistAnchor(prevIdx);
      cardEnteredAtRef.current = Date.now();
      playCardTick(settings.soundTicks);
    }
  }, [
    cardIndex,
    persistAnchor,
    settings.sentenceSpotlight,
    settings.soundTicks,
    showChapterSynthesis,
    spotlightSentenceIdx,
  ]);

  const isCurrentCardSparked = useMemo(() => {
    if (!currentCard || !activeDoc) return false;
    const cardText = currentCard.blocks.map((b) => b.text).join(' ');
    return sparks.some(
      (s) => s.docId === activeDoc.id && s.quote === cardText
    );
  }, [activeDoc, currentCard, sparks]);

  const handleSaveSpark = useCallback(
    (customReflection?: string) => {
      if (!currentCard || !activeDoc) return;
      const selection = window.getSelection()?.toString().trim();
      const quoteText =
        selection && selection.length >= 12
          ? selection
          : currentCard.blocks.map((b) => b.text).join(' ');

      const existing = sparks.find(
        (s) =>
          s.docId === activeDoc.id &&
          s.quote === quoteText &&
          !customReflection
      );
      if (existing) {
        const filtered = sparks.filter((s) => s.id !== existing.id);
        setSparks(filtered);
        saveSparks(filtered);
        flashNotice('Removed Spark');
        return;
      }

      const newSpark: SparkHighlight = {
        id: `spark_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        docId: activeDoc.id,
        docTitle: activeDoc.title,
        chapterTitle: currentCard.chapterTitle,
        quote: quoteText,
        reflection: customReflection,
        isSynthesis: Boolean(customReflection),
        createdAt: Date.now(),
      };
      const updated = [newSpark, ...sparks];
      setSparks(updated);
      saveSparks(updated);
      playSparkChime(settings.soundTicks);
      flashNotice(
        customReflection ? 'Chapter takeaway saved to Sparks' : 'Saved to Sparks'
      );
    },
    [activeDoc, currentCard, flashNotice, settings.soundTicks, sparks]
  );

  // Native System Tray commands
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    onNativeMenuCommand((cmd) => {
      if (cmd === 'open-upload') setShowUpload(true);
      else if (cmd === 'open-library') setDrawerTab('library');
      else if (cmd === 'next-card') stepForward();
      else if (cmd === 'prev-card') stepBackward();
      else if (cmd === 'toggle-spark') handleSaveSpark();
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [handleSaveSpark, stepBackward, stepForward]);

  const handleDesktopDock = useCallback(async (mode: DockMode) => {
    const next = await setDockMode(mode);
    setDesktop(next);
  }, []);

  const handleTogglePin = useCallback(async () => {
    const next = await setAlwaysOnTop(!desktop.alwaysOnTop);
    setDesktop(next);
    flashNotice(
      next.alwaysOnTop ? 'Pinned above other windows' : 'Unpinned window'
    );
  }, [desktop.alwaysOnTop, flashNotice]);

  // Global keyboard shortcuts inside window
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handleTogglePin();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setShowUpload(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setDrawerTab('library');
        return;
      }

      if (e.key === 'Escape') {
        setShowUpload(false);
        setShowTypography(false);
        setShowWaitPopover(false);
        setShowWindowPopover(false);
        setDrawerTab(null);
        setStoppingCueBanner(null);
        return;
      }

      if (isInput || showUpload || drawerTab !== null) return;

      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowRight' ||
        e.key === 'j' ||
        e.key === 'J' ||
        (e.key === ' ' && !e.shiftKey)
      ) {
        e.preventDefault();
        stepForward();
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowLeft' ||
        e.key === 'k' ||
        e.key === 'K' ||
        (e.key === ' ' && e.shiftKey)
      ) {
        e.preventDefault();
        stepBackward();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleSaveSpark();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        updateSettings({ sentenceSpotlight: !settings.sentenceSpotlight });
      } else if (e.key === '1') {
        updateSettings({ rung: 'pulse' });
      } else if (e.key === '2') {
        updateSettings({ rung: 'stride' });
      } else if (e.key === '3') {
        updateSettings({ rung: 'flow' });
      } else if (e.key === '4') {
        updateSettings({ rung: 'page' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drawerTab,
    handleSaveSpark,
    handleTogglePin,
    settings.sentenceSpotlight,
    showUpload,
    stepBackward,
    stepForward,
    updateSettings,
  ]);

  const lastWheelRef = useRef(0);
  const handleStageWheel = (e: React.WheelEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const cardScrollable = el.scrollHeight > el.clientHeight + 12;
    if (cardScrollable) {
      const atBottom =
        el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
      const atTop = el.scrollTop <= 8;
      if (e.deltaY > 0 && !atBottom) return;
      if (e.deltaY < 0 && !atTop) return;
    }

    if (Math.abs(e.deltaY) < 26) return;
    const now = Date.now();
    if (now - lastWheelRef.current < 340) return;
    lastWheelRef.current = now;
    if (e.deltaY > 0) stepForward();
    else stepBackward();
  };

  const handleImportedDocument = (doc: ReadingDocument) => {
    const nextLib = [doc, ...library];
    setLibrary(nextLib);
    saveLibrary(nextLib);
    setActiveDocId(doc.id);
    saveActiveDocId(doc.id);
    setShowUpload(false);
    flashNotice(`Opened “${doc.title}”`);
  };

  const handleSelectDoc = (docId: string) => {
    setActiveDocId(docId);
    saveActiveDocId(docId);
  };

  const handleJumpToChapter = (chapterIdx: number) => {
    if (!activeDoc) return;
    const chapter = activeDoc.chapters[chapterIdx];
    if (!chapter || chapter.blocks.length === 0) return;
    const firstBlockId = chapter.blocks[0].id;
    const targetCardIdx = findCardIndexForAnchor(cards, firstBlockId);
    setCardIndex(targetCardIdx);
    setSpotlightSentenceIdx(0);
    setShowChapterSynthesis(false);
    persistAnchor(targetCardIdx);
  };

  const handleDeleteDoc = (docId: string) => {
    if (library.length <= 1) return;
    const remaining = library.filter((d) => d.id !== docId);
    setLibrary(remaining);
    saveLibrary(remaining);
    if (activeDocId === docId) {
      setActiveDocId(remaining[0].id);
      saveActiveDocId(remaining[0].id);
    }
  };

  const handleDeleteSpark = (sparkId: string) => {
    const next = sparks.filter((s) => s.id !== sparkId);
    setSparks(next);
    saveSparks(next);
  };

  const handleWindowDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setWindowDragOver(false);
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    const file = e.dataTransfer.files[0];
    flashNotice(`Importing "${file.name}"…`);
    try {
      const doc = await parseUploadedFile(file);
      handleImportedDocument(doc);
    } catch (err: any) {
      flashNotice(err?.message || 'Could not import that file.');
    }
  };

  if (!hydrated || !activeDoc || !currentCard) {
    return (
      <div className="app-loading-shell">
        <span className="loading-wordmark">DoomRead</span>
      </div>
    );
  }

  const bookProgressPct =
    cards.length <= 1
      ? 100
      : Math.round((cardIndex / (cards.length - 1)) * 100);

  const prevGhostLine = prevCard
    ? prevCard.sentences[prevCard.sentences.length - 1] || ''
    : '';

  const timerRingProgress =
    waitTotalSec && waitTotalSec > 0
      ? ((waitTotalSec - waitRemainingSec) / waitTotalSec) * 100
      : 0;

  let runningSentenceCursor = 0;

  return (
    <div
      className={`doomread-root paper-${settings.paperStock} font-${settings.typeface} ${
        settings.airySpacing ? 'is-airy' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!showUpload) setWindowDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setWindowDragOver(false);
      }}
      onDrop={handleWindowDrop}
    >
      <div className="app-viewport">
        {/* FUNCTIONAL LAYER: Floating Liquid Glass Top Navigation Bar */}
        <header className="top-glass-bar glass-regular">
          <div className="toolbar-leading">
            <button
              type="button"
              className="book-pill-btn"
              onClick={() => setDrawerTab('library')}
              title="Open Library, Chapters, Sparks & Focus Insights (Ctrl+L)"
            >
              <span
                className="book-dot"
                style={{ backgroundColor: activeDoc.coverAccent }}
                aria-hidden="true"
              />
              <span className="book-pill-title">{activeDoc.title}</span>
            </button>
          </div>

          <div className="toolbar-trailing">
            {/* Bounded Wait-Timer Capsule */}
            <button
              type="button"
              className={`toolbar-capsule ${
                waitTotalSec !== null ? 'is-running' : ''
              }`}
              onClick={() => setShowWaitPopover((v) => !v)}
              aria-label="While-I-Wait Reading Timer"
              title="Start a 47s, 2m, or 5m While-I-Wait Timer"
            >
              {waitTotalSec !== null ? (
                <>
                  <svg
                    className="timer-ring-svg"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <circle
                      className="timer-ring-track"
                      cx="10"
                      cy="10"
                      r="7.5"
                    />
                    <circle
                      className="timer-ring-fill"
                      cx="10"
                      cy="10"
                      r="7.5"
                      strokeDasharray={47.12}
                      strokeDashoffset={
                        47.12 - (47.12 * timerRingProgress) / 100
                      }
                    />
                  </svg>
                  <span className="timer-countdown-label">
                    {formatTimer(waitRemainingSec)}
                  </span>
                </>
              ) : (
                <>
                  <Clock size={14} />
                  <span className="capsule-text">Wait</span>
                </>
              )}
            </button>

            {/* Aa & Attention Ladder Controls */}
            <button
              type="button"
              className="toolbar-capsule"
              onClick={() => setShowTypography((v) => !v)}
              aria-label="Reading Appearance and Attention Ladder"
              title="Typography, Paper Stock & Attention Ladder"
            >
              <Type size={14} />
              <span className="capsule-text">
                {RUNG_SPECS[settings.rung].label}
              </span>
            </button>

            {/* Upload Book or Article */}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowUpload(true)}
              aria-label="Add Book or Article"
              title="Add EPUB, PDF, Article URL, or Text (Ctrl+O)"
            >
              <Plus size={17} />
            </button>

            {/* Always-on-Top Pin */}
            <button
              type="button"
              className={`icon-btn ${desktop.alwaysOnTop ? 'is-pinned' : ''}`}
              onClick={handleTogglePin}
              aria-label={
                desktop.alwaysOnTop
                  ? 'Unpin Always-on-Top Window'
                  : 'Keep Floating Above Other Apps'
              }
              title="Keep Floating Above Other Apps (Ctrl+Shift+P)"
            >
              <Pin size={15} />
            </button>

            {/* Sidecar Docking & System Tray Menu */}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowWindowPopover((v) => !v)}
              aria-label="Sidecar Position and Background Tray Options"
              title="Dock Right / Left / Studio & System Tray (Alt+Shift+R)"
            >
              {desktop.dockMode === 'left' ? (
                <PanelLeft size={16} />
              ) : (
                <PanelRight size={16} />
              )}
            </button>
          </div>
        </header>

        {/* Scroll Edge Fade Band beneath floating glass bar */}
        <div className="scroll-edge-mask" aria-hidden="true" />

        {/* Stopping Cue Banner when Wait-Timer completes */}
        {stoppingCueBanner && (
          <div
            className="stopping-cue-banner glass-regular"
            role="status"
            aria-live="polite"
          >
            <div className="stopping-cue-copy">
              <BellRing size={17} className="stopping-icon" />
              <div>
                <strong>
                  {formatTimer(stoppingCueBanner.durationSec)} wait complete
                </strong>
                <span>
                  {stoppingCueBanner.scrolls}{' '}
                  {stoppingCueBanner.scrolls === 1 ? 'scroll' : 'scrolls'}{' '}
                  reclaimed while preserving your task focus.
                </span>
              </div>
            </div>
            <div className="stopping-cue-actions">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setStoppingCueBanner(null);
                  stepForward();
                }}
              >
                +1 Card
              </button>
              <button
                type="button"
                className="btn-prominent btn-sm"
                onClick={() => setStoppingCueBanner(null)}
              >
                Back to Work
              </button>
            </div>
          </div>
        )}

        {/* Auto-Wean Level-Up Agency Banner */}
        {weanToast && (
          <div className="wean-toast glass-regular" role="status">
            <span>
              Focus steady — stepped up to{' '}
              <strong>{RUNG_SPECS[weanToast.to].label}</strong>
            </span>
            <div className="wean-toast-btns">
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => {
                  updateSettings({ rung: weanToast.from });
                  setWeanToast(null);
                }}
              >
                Stay on {RUNG_SPECS[weanToast.from].label}
              </button>
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => setWeanToast(null)}
              >
                Keep
              </button>
            </div>
          </div>
        )}

        {/* CONTENT LAYER: Opaque Aperture Stage (Zero Glass on Content) */}
        <main
          className="aperture-stage"
          onWheel={handleStageWheel}
          aria-label="Reading Stage"
        >
          <div className="aperture-column">
            {/* Altmann & Trafton (2002) Resumption Lag Anchor */}
            {prevGhostLine && !showChapterSynthesis ? (
              <button
                type="button"
                className="ghost-context-anchor"
                onClick={stepBackward}
                title="Return to previous card (Up Arrow)"
              >
                <span className="ghost-eyebrow">Previously</span>
                <span className="ghost-line">{prevGhostLine}</span>
              </button>
            ) : (
              <div className="ghost-context-spacer" aria-hidden="true" />
            )}

            {/* Active Thought Card or End-of-Chapter Synthesis */}
            {showChapterSynthesis ? (
              <ChapterSynthesisCard
                chapterTitle={currentCard.chapterTitle}
                chapterIndex={currentCard.chapterIndex}
                totalChapters={activeDoc.chapters.length}
                chapterWords={
                  activeDoc.chapters[currentCard.chapterIndex]?.wordCount ||
                  currentCard.wordCount
                }
                hasNextChapter={cardIndex < cards.length - 1}
                onSaveTakeaway={(takeaway) => handleSaveSpark(takeaway)}
                onContinue={stepForward}
              />
            ) : (
              <article
                key={currentCard.id}
                className={`reading-card anim-${transitionDir}`}
                style={
                  {
                    '--reader-font-size': `${settings.fontSizePx}px`,
                  } as React.CSSProperties
                }
              >
                {settings.pacerEnabled && (
                  <div className="cadence-pacer-track" aria-hidden="true">
                    <div
                      className="cadence-pacer-fill"
                      style={{ width: `${pacerPct}%` }}
                    />
                  </div>
                )}

                <div className="card-meta-header">
                  <button
                    type="button"
                    className="chapter-crumb-btn"
                    onClick={() => setDrawerTab('chapters')}
                    title="View Table of Contents"
                  >
                    <BookOpen size={13} />
                    <span>{currentCard.chapterTitle}</span>
                  </button>

                  <div className="card-meta-right">
                    <span className="card-pace-tag">
                      ~{currentCard.estimatedSeconds}s
                    </span>
                    <button
                      type="button"
                      className={`spark-action-btn ${
                        isCurrentCardSparked ? 'is-sparked' : ''
                      }`}
                      onClick={() => handleSaveSpark()}
                      aria-label={
                        isCurrentCardSparked
                          ? 'Saved to Sparks (Click to remove)'
                          : 'Save Passage to Sparks (H)'
                      }
                      title="Save Passage or Highlighted Text to Sparks (H)"
                    >
                      <Sparkles size={15} />
                    </button>
                  </div>
                </div>

                <div className="card-prose">
                  {currentCard.blocks.map((blk, bIdx) => {
                    const renderBlockContent = () => {
                      if (!settings.sentenceSpotlight) {
                        return blk.text;
                      }
                      return blk.sentences.map((sent, sIdx) => {
                        const globalIdx = runningSentenceCursor++;
                        const isFocused = globalIdx === spotlightSentenceIdx;
                        return (
                          <span
                            key={sIdx}
                            className={`spotlight-sentence ${
                              isFocused ? 'is-focused' : 'is-dimmed'
                            }`}
                            onClick={() => setSpotlightSentenceIdx(globalIdx)}
                          >
                            {sent}{' '}
                          </span>
                        );
                      });
                    };

                    if (blk.type === 'heading') {
                      return (
                        <h1 key={bIdx} className="prose-heading">
                          {renderBlockContent()}
                        </h1>
                      );
                    }
                    if (blk.type === 'quote') {
                      return (
                        <blockquote key={bIdx} className="prose-quote">
                          {renderBlockContent()}
                        </blockquote>
                      );
                    }
                    return (
                      <p key={bIdx} className="prose-paragraph">
                        {renderBlockContent()}
                      </p>
                    );
                  })}
                </div>

                <footer className="card-footer-row">
                  <span className="card-counter">
                    Card {cardIndex + 1} of {cards.length} · {bookProgressPct}%
                  </span>
                  <button
                    type="button"
                    className="reclaimed-chip"
                    onClick={() => setDrawerTab('science')}
                    title="View Attention & Doomscroll-Weaning Insights"
                  >
                    {metrics.scrollsReclaimed} scrolls reclaimed
                  </button>
                </footer>
              </article>
            )}

            {/* Kinetic Next-Card Horizon Bar */}
            <div className="kinetic-horizon-bar">
              <button
                type="button"
                className="step-nav-btn is-prev"
                onClick={stepBackward}
                disabled={
                  cardIndex === 0 &&
                  spotlightSentenceIdx === 0 &&
                  !showChapterSynthesis
                }
                aria-label="Previous Card"
                title="Previous Card (Up Arrow)"
              >
                <ArrowUp size={16} />
              </button>

              <button
                type="button"
                className="horizon-next-card-btn"
                onClick={stepForward}
                disabled={
                  !showChapterSynthesis &&
                  !currentCard.isChapterEnd &&
                  cardIndex >= cards.length - 1 &&
                  (!settings.sentenceSpotlight ||
                    spotlightSentenceIdx >= currentCard.sentences.length - 1)
                }
              >
                <span className="horizon-next-label">
                  {settings.sentenceSpotlight &&
                  !showChapterSynthesis &&
                  spotlightSentenceIdx < currentCard.sentences.length - 1
                    ? 'Next Sentence'
                    : currentCard.isChapterEnd && !showChapterSynthesis
                    ? 'Complete Section'
                    : nextCard
                    ? `Next Card · ~${nextCard.estimatedSeconds}s`
                    : 'Finished Book'}
                </span>
                {nextCard && !showChapterSynthesis && (
                  <span className="horizon-preview-snippet">
                    {nextCard.sentences[0]}
                  </span>
                )}
                <ArrowDown size={15} className="horizon-arrow" />
              </button>
            </div>
          </div>
        </main>

        {/* Subtle Transient Feedback Pill */}
        {statusNotice && (
          <div className="transient-notice glass-regular" role="status">
            {statusNotice}
          </div>
        )}

        {/* Full-Window Drag-and-Drop Overlay */}
        {windowDragOver && (
          <div className="global-drop-overlay glass-regular">
            <BookOpen size={30} />
            <strong>Drop EPUB, PDF, or Markdown to Read</strong>
          </div>
        )}

        {/* Popovers & Sheets (Functional Layer) */}
        {showTypography && (
          <TypographyPopover
            settings={settings}
            onUpdate={updateSettings}
            onClose={() => setShowTypography(false)}
          />
        )}

        {showWaitPopover && (
          <WaitTimerPopover
            activeTotalSec={waitTotalSec}
            remainingSec={waitRemainingSec}
            onStart={(seconds) => {
              setWaitTotalSec(seconds);
              setWaitRemainingSec(seconds);
              setWaitSessionScrolls(0);
              setStoppingCueBanner(null);
              flashNotice(`Started ${formatTimer(seconds)} wait session`);
            }}
            onCancel={() => {
              setWaitTotalSec(null);
              setWaitRemainingSec(0);
            }}
            onClose={() => setShowWaitPopover(false)}
          />
        )}

        {showWindowPopover && (
          <SidecarWindowPopover
            desktop={desktop}
            onSetDock={handleDesktopDock}
            onTogglePin={handleTogglePin}
            onHideToTray={() => hideToTray()}
            onQuit={() => quitDoomRead()}
            onClose={() => setShowWindowPopover(false)}
          />
        )}

        {showUpload && (
          <UploadSheet
            onClose={() => setShowUpload(false)}
            onImported={handleImportedDocument}
          />
        )}

        {drawerTab !== null && (
          <LibraryAndInsightsSheet
            initialTab={drawerTab}
            library={library}
            activeDoc={activeDoc}
            metrics={metrics}
            sparks={sparks}
            onSelectDoc={handleSelectDoc}
            onJumpToChapter={handleJumpToChapter}
            onDeleteDoc={handleDeleteDoc}
            onDeleteSpark={handleDeleteSpark}
            onOpenUpload={() => {
              setDrawerTab(null);
              setShowUpload(true);
            }}
            onClose={() => setDrawerTab(null)}
          />
        )}
      </div>
    </div>
  );
};

export default App;
