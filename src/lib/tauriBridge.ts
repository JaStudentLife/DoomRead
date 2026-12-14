import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { BlockType, DesktopState, DockMode } from '../types';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

export async function getSidecarState(): Promise<DesktopState> {
  if (!isTauriRuntime()) {
    return { isNativeTauri: false, dockMode: 'right', alwaysOnTop: true };
  }
  return invoke<DesktopState>('get_sidecar_state');
}

export async function setDockMode(mode: DockMode): Promise<DesktopState> {
  if (!isTauriRuntime()) {
    return { isNativeTauri: false, dockMode: mode, alwaysOnTop: mode !== 'studio' };
  }
  return invoke<DesktopState>('set_dock_mode', { mode });
}

export async function setAlwaysOnTop(
  alwaysOnTop: boolean
): Promise<DesktopState> {
  if (!isTauriRuntime()) {
    return { isNativeTauri: false, dockMode: 'right', alwaysOnTop };
  }
  return invoke<DesktopState>('set_always_on_top', { alwaysOnTop });
}

export async function hideToTray(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('hide_to_tray');
}

export async function quitDoomRead(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('quit_doomread');
}

export interface NativeExtractedArticle {
  title: string;
  author: string;
  siteName: string;
  excerpt: string;
  blocks: Array<{ type: BlockType; text: string }>;
  sourceUrl: string;
}

export async function extractArticleNative(
  url: string
): Promise<NativeExtractedArticle> {
  if (!isTauriRuntime()) {
    throw new Error('Article extraction requires the standalone DoomRead app.');
  }
  return invoke<NativeExtractedArticle>('extract_article', { url });
}

export async function readNativeStore<T>(key: string): Promise<T | null> {
  if (!isTauriRuntime()) return null;
  const raw = await invoke<string | null>('read_storage_key', { key });
  if (!raw) return null;
  return JSON.parse(raw) as T;
}

export async function writeNativeStore<T>(
  key: string,
  value: T
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('write_storage_key', {
    key,
    value: JSON.stringify(value),
  });
}

export async function onSidecarStateChanged(
  cb: (state: DesktopState) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<DesktopState>('sidecar:state-changed', (event) => {
    cb(event.payload);
  });
}

export async function onNativeMenuCommand(
  cb: (cmd: string) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<string>('menu:command', (event) => {
    cb(event.payload);
  });
}
