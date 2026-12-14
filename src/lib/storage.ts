import { get, set } from 'idb-keyval';
import type {
  AttentionMetrics,
  ReaderSettings,
  ReadingDocument,
  SparkHighlight,
} from '../types';
import { getStarterLibrary } from './starterLibrary';
import {
  isTauriRuntime,
  readNativeStore,
  writeNativeStore,
} from './tauriBridge';

const KEYS = {
  LIBRARY: 'doomread_library_v1',
  ACTIVE_DOC_ID: 'doomread_active_doc_v1',
  SETTINGS: 'doomread_settings_v1',
  METRICS: 'doomread_metrics_v1',
  SPARKS: 'doomread_sparks_v1',
};

export const DEFAULT_SETTINGS: ReaderSettings = {
  rung: 'pulse',
  autoWean: true,
  fontSizePx: 19,
  typeface: 'serif',
  airySpacing: false,
  sentenceSpotlight: false,
  pacerEnabled: false,
  pacerWpm: 220,
  paperStock: 'auto',
  soundTicks: true,
};

export const DEFAULT_METRICS: AttentionMetrics = {
  totalWordsRead: 0,
  scrollsReclaimed: 0,
  cardsCompleted: 0,
  waitSessionsCompleted: 0,
  wordsByRung: {
    pulse: 0,
    stride: 0,
    flow: 0,
    page: 0,
  },
  recentDaysActive: [],
};

async function readKey<T>(key: string): Promise<T | undefined> {
  if (isTauriRuntime()) {
    const val = await readNativeStore<T>(key);
    if (val !== null && val !== undefined) return val;
  }
  return get<T>(key);
}

async function writeKey<T>(key: string, value: T): Promise<void> {
  if (isTauriRuntime()) {
    await writeNativeStore(key, value);
    return;
  }
  await set(key, value);
}

export async function loadAppState(): Promise<{
  library: ReadingDocument[];
  activeDocId: string;
  settings: ReaderSettings;
  metrics: AttentionMetrics;
  sparks: SparkHighlight[];
}> {
  try {
    const [storedLib, storedActiveId, storedSettings, storedMetrics, storedSparks] =
      await Promise.all([
        readKey<ReadingDocument[]>(KEYS.LIBRARY),
        readKey<string>(KEYS.ACTIVE_DOC_ID),
        readKey<ReaderSettings>(KEYS.SETTINGS),
        readKey<AttentionMetrics>(KEYS.METRICS),
        readKey<SparkHighlight[]>(KEYS.SPARKS),
      ]);

    const library =
      storedLib && storedLib.length > 0 ? storedLib : getStarterLibrary();
    if (!storedLib || storedLib.length === 0) {
      await writeKey(KEYS.LIBRARY, library);
    }

    const activeDocId =
      storedActiveId && library.some((d) => d.id === storedActiveId)
        ? storedActiveId
        : library[0].id;

    return {
      library,
      activeDocId,
      settings: { ...DEFAULT_SETTINGS, ...(storedSettings || {}) },
      metrics: {
        ...DEFAULT_METRICS,
        ...(storedMetrics || {}),
        wordsByRung: {
          ...DEFAULT_METRICS.wordsByRung,
          ...(storedMetrics?.wordsByRung || {}),
        },
      },
      sparks: storedSparks || [],
    };
  } catch {
    const fallback = getStarterLibrary();
    return {
      library: fallback,
      activeDocId: fallback[0].id,
      settings: DEFAULT_SETTINGS,
      metrics: DEFAULT_METRICS,
      sparks: [],
    };
  }
}

export async function saveLibrary(library: ReadingDocument[]): Promise<void> {
  try {
    await writeKey(KEYS.LIBRARY, library);
  } catch {
    // ignore
  }
}

export async function saveActiveDocId(docId: string): Promise<void> {
  try {
    await writeKey(KEYS.ACTIVE_DOC_ID, docId);
  } catch {
    // ignore
  }
}

export async function saveSettings(settings: ReaderSettings): Promise<void> {
  try {
    await writeKey(KEYS.SETTINGS, settings);
  } catch {
    // ignore
  }
}

export async function saveMetrics(metrics: AttentionMetrics): Promise<void> {
  try {
    await writeKey(KEYS.METRICS, metrics);
  } catch {
    // ignore
  }
}

export async function saveSparks(sparks: SparkHighlight[]): Promise<void> {
  try {
    await writeKey(KEYS.SPARKS, sparks);
  } catch {
    // ignore
  }
}
