# DoomRead — Standalone Rust + Tauri v2 Cognitive Sidecar

A featherweight, standalone native desktop reading sidecar built in **Rust (Tauri v2)** and **React/TypeScript**—engineered from peer-reviewed ADHD, cognitive neuroscience, eye-tracking reading geometry, and ACM CHI digital-wellbeing research to help you **wean off doomscrolling** during micro-waits.

---

## Launch Standalone App

Double-click **`DoomRead.exe`** directly in this folder (or in `src-tauri\target\release\doomread.exe`).

No Node server, no browser tab, and no bundled Chromium binary—DoomRead runs natively on Windows WebView2 + Rust at a fraction of Electron's memory footprint.

### Running All Day as a Background Sidecar
- **System Tray Daemon:** Closing the window (`X` or **Hide to Tray**) keeps DoomRead quietly alive in your Windows System Tray with zero CPU drain.
- **Instant Global Summon (`Alt + Shift + R`):** Press **`Alt + Shift + R`** from any application (your IDE, terminal, video editor, or game) to summon or hide DoomRead immediately while waiting on something.
- **Single-Instance Guard:** Launching `DoomRead.exe` while it is already in the tray simply focuses your existing Sidecar window.
- **Right-Click Tray Menu:** Switch between **Right Sidecar**, **Left Sidecar**, **Floating Widget**, and **Studio Window**, toggle **Always-on-Top**, add a book, or select **Quit DoomRead** to exit completely.

---

## Uploading Your Own Books & Articles

Click **`+`** in the top glass bar (or press `Ctrl + O`), or **drag and drop any file directly onto the DoomRead window**:
- **`.epub`** — Full archive extraction (chapters, Table of Contents, metadata, and embedded book covers).
- **`.pdf`** — Smart paragraph and section-heading reconstruction across multi-page books and papers.
- **Article URLs (`https://...`)** — Native Rust HTTP + HTML prose extractor strips navigation, ads, and sidebars into clean cards.
- **`.md`, `.txt`, `.html` & Paste Text** — Instant reading deck creation from essays, papers, or study notes.
- **Native `%APPDATA%` Persistence:** Your entire library, reading positions, Attention Ladder progress, and saved **Sparks** are stored durably on disk under `%APPDATA%\com.doomread.sidecar\store\`.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Alt + Shift + R`** *(Global)* | Summon or Hide DoomRead Sidecar from anywhere in Windows |
| `Space` / `↓` / `J` / Scroll Wheel | Advance to Next Card (or Next Sentence when Spotlight is on) |
| `Shift + Space` / `↑` / `K` | Step back to Previous Card |
| `H` | Save active card (or highlighted phrase) to **Sparks** |
| `S` | Toggle **Sentence Spotlight** (dims surrounding sentences) |
| `1` · `2` · `3` · `4` | Switch Attention Ladder rung (`Pulse` · `Stride` · `Flow` · `Page`) |
| `Ctrl + Shift + P` | Toggle **Always-on-Top** window pin |
| `Ctrl + O` / `Ctrl + L` | Open **Add Book or Article** / Open **Library & Insights** |

---

## Building From Source

```powershell
npm run build
```
Compiles the frontend bundle and links the optimized Rust release binary (`lto = true`, `opt-level = "s"`, `strip = true`) at `src-tauri\target\release\doomread.exe`.
