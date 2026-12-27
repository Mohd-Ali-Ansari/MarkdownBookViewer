# Markdown Book Viewer

Cross-platform desktop Markdown note-taking, technical diagramming, and multi-chapter book publishing studio (**Windows, macOS, Linux**) built with **Electron + React + TypeScript + Vite**.

> **Interactive Animated Architecture Diagram:** Open [`docs/architecture.html`](docs/architecture.html) in any browser to view the animated system, smart PDF layout engine, and `.exe` build/update architecture diagrams.

---

## Features

### Workspace, Books & Chapters
- **Single-Line Integrated Menu Bar**: `File`, `Edit`, `View`, and `Help` dropdowns on the same top bar as `📑 Index`, `📄 Page Setup`, `🧩 Header/Footer`, `📤 Export`, `⌨ Shortcuts`, `🎨 Theme`, and the top-right app brand + active book folder address.
- **Multi-Folder Books**: Add one or multiple local folders (`+ Folders` / `Ctrl+Shift+O`); every `.md` file inside becomes a chapter with natural sorting and drag-and-drop reordering.
- **Collapsible Left Sidebar**: Close (`✕`) or reopen (`☰ Sidebar` / `Ctrl+\`) the sidebar anytime.
- **Inline & Context-Menu Book/Chapter Controls**:
  - **Books**: Inline `✎ Rename Book` and `✕ Remove from Workspace`, plus right-click menu (`New Chapter`, `Reveal in Explorer`, `Index Settings`, `Header & Footer`).
  - **Chapters**: Inline `✎ Rename Chapter` and `✕ Remove from Workspace` (hides from the workspace without deleting from disk), plus right-click **`🗑 Delete Chapter`** to delete from disk.
- **New Markdown Chapter (`+` / `Ctrl+N`)**: In-app modal prompt (`InputPromptModal`) for creating chapters, renaming books/chapters, and inserting links cleanly inside Electron.
- **Find in All Book Files (`Ctrl+Shift+F`)**: Search and batch-replace across every chapter in the active book and jump straight to the matching offset.

### Markdown Studio & Bi-Directional Sync
- **4 View Modes**: **Split** (`Ctrl+1`), **Preview** (`Ctrl+2`), **Source** (`Ctrl+3`), and **Book View** (`Ctrl+4`).
- **Bi-Directional Double-Click Navigation**: Double-click anywhere in Preview (including headings, paragraphs, code lines, math blocks, tables, or Mermaid diagrams) to jump to the exact line/word in Source, and vice versa — backed by exact original 1-based `data-line` preservation.
- **Editable Rich Preview**: Direct `contenteditable` editing (`domToMarkdown`), 100-step Undo/Redo, Formatting Ribbon, Find & Replace (`Ctrl+F` / `Ctrl+H`), and `Tab`/`Shift+Tab` block indentation.
- **Auto Save Toggle & Refresh**: Toggleable 750ms debounced Auto Save (`Auto Save: On/Off`), manual Save (`Ctrl+S`), Save As (`Ctrl+Shift+S`), and **↻ Refresh** (`F5`) from disk.
- **Direct Image Paste & Drag-Drop**: Paste (`Ctrl+V`) or drop images directly into Source or Preview; saved once into `<book>/assets/` with relative links and lightbox zoom (`Click`) / delete controls.

### Diagrams, Math & Themes
- **Mermaid Diagrams (`mermaid` v12)**: Automatic client + export SVG rendering with **2-stage automatic syntax sanitization** (`sanitizeMermaidCode`) that repairs invalid `\"` escaped quotes, unescaped `<placeholders>`, and unquoted flowchart/edge symbols automatically.
- **Embedded Excalidraw Studio**: Draw/edit vector diagrams in-app; saves `.excalidraw`, `.svg`, and `.png` in `<book>/assets/` for re-editing anytime.
- **KaTeX Math Formulas**: Single-line display (`$$...$$`) and inline (`$...$`) math without `$100` currency conflicts.
- **Always-Wrap Code Blocks**: Configurable line numbers (`showLineNumbers`) and wrapped logical line-number gutter in Source editor.
- **5 Built-In Themes + Font Customization**: `dark`, `light`, `high-contrast`, `high-contrast-light`, and `sepia`, with crisp high-contrast dark text across light themes, form fields, and print previews.

### Smart Book Pagination & Multi-Format Export Studio
- **Paper & Typography Controls**: `A4`, `Letter`, `Legal`, `A5`, `B5`, Portrait/Landscape, Top/Bottom/Left/Right margins (mm), Font Size, Line Height, and `Escape` to close.
- **Configurable Index (TOC)**: Heading depth (`H1`–`H6`), chapter entries, numbering (`decimal`, `roman`, `bullet`, `none`), and physical **TOC page numbers**.
- **Programmable Header & Footer**: Separate **Show Header** / **Show Footer** checkboxes, template variables (`{{book_title}}`, `{{chapter_title}}`, `{{page}}`, `{{total_pages}}`, `{{date}}`, etc.), divider toggle, odd/even mirroring, and custom JS expression hooks.
- **Manual Page Breaks**: `<!-- pagebreak -->` or `\pagebreak` cleanly breaks pages in Book View, Export Preview, and PDFs.
- **Export Scope**:
  - **Full Book** (with optional Cover & TOC)
  - **Current Chapter**
  - **All Chapters Individually** (batch-exports every chapter to its own `.pdf`, `.docx`, `.html`, `.png`/`.jpg`, or `.md` file in one chosen folder)
- **Smart PDF Layout Engine (`printToPDF`)**:
  - Reuses a single hidden Chromium `BrowserWindow` + cached KaTeX fonts & local assets for fast batch PDF export.
  - **Overflow Splitting**: Automatically splits overflowing code blocks (`.code-line`s), lists (`<ul>`/`<ol>`), tables (`<tr>`s), and blockquotes onto continuation pages so nothing is ever clipped near the footer.
  - **Configurable Mermaid Compression Buckets** (saved in `.book_config.json` & editable in Export Studio): Compresses diagrams up to **50%** when `< 10` nodes (`maxNodes: 9`) and up to **35%** for larger diagrams (`10+` nodes).
  - **Blank-Space Packing & Deferred Diagram Labels**: Fills blank gaps before oversized diagrams with same-chapter text first, removes empty pages, and labels deferred diagrams with **`Question N (from previous page)`**.
  - **Print-Ready Styling**: Full text justification (`text-align: justify`), `#000000` dark ink across body/headers/footers/code/Mermaid labels, and crisp header/footer separation.

### Windows Integration & In-App Updates
- **One-Click Windows Installer (`nsis`)**: Installs silently in one click (`perMachine: false`), creates Desktop & Start Menu shortcuts, and registers `.md`, `.markdown`, and `.mdx` file associations.
- **Double-Click `.md` Files to Open**: Launching from Windows Explorer (both cold start and single-instance `second-instance`) adds the parent folder and opens that Markdown file immediately.
- **In-App Updater (`Help → Check / Install App Update...`)**: Scans your configured `release/` folder for newer `Markdown Book Viewer Setup *.exe` builds (by SemVer or newer build timestamp), optionally rebuilds a new `.exe` from your source repo, and launches the one-click installer to update in place.

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (React 18 + Vite)"]
    UI["App.tsx / Top Menu Bar / Sidebar"]
    ED["SourceEditor ↔ RichPreview (data-line Sync)"]
    EXP["ExportModal (Paper Preview & Buckets)"]
    UPD["UpdateModal (In-App Updater)"]
  end

  subgraph Bridge["Preload (contextBridge)"]
    API["window.mbvApi (Typed IPC)"]
  end

  subgraph Main["Electron Main Process & Services"]
    WIN["main.ts (BrowserWindow, Single-Instance, CLI .md Open, Asset HTTP)"]
    WS["WorkspaceService (workspace.json, .book_config.json)"]
    BS["BookService (Chapters, excludedChapters, Atomic Writes)"]
    EX["ExportService (Smart Overflow Split, Mermaid Buckets, Batch PDF, DOCX)"]
  end

  UI --> API
  ED --> API
  EXP --> API
  UPD --> API
  API --> WIN
  WIN --> WS
  WIN --> BS
  WIN --> EX
```

For the **interactive animated HTML architecture diagrams** (with live packet animations and clickable node inspector for System IPC, Smart PDF Engine, and EXE Update Lifecycle), open [`docs/architecture.html`](docs/architecture.html) in your browser.

---

## Dependencies

### Runtime Dependencies (`package.json`)
| Package | Version | Purpose |
|---|---|---|
| `@excalidraw/excalidraw` | `^0.17.6` | Embedded vector diagramming canvas & SVG/PNG export |
| `docx` | `^9.1.1` | Native Microsoft Word (`.docx`) book & chapter export |
| `highlight.js` | `^11.11.1` | Syntax highlighting for fenced code blocks |
| `html2canvas` | `^1.4.1` | High-DPI `.png` / `.jpg` page image rendering |
| `jszip` | `^3.10.1` | Bundling multi-page image exports into `.zip` archives |
| `katex` | `^0.19.1` | LaTeX display (`$$...$$`) & inline (`$...$`) math typesetting |
| `@types/katex` | `^0.16.8` | TypeScript declarations for KaTeX |
| `mermaid` | `^12.4.1` | Diagram rendering (`flowchart`, `sequence`, `class`, `state`, etc.) |
| `react` | `^18.3.1` | UI component framework |
| `react-dom` | `^18.3.1` | React DOM renderer |

### Development & Build Dependencies (`devDependencies`)
| Package | Version | Purpose |
|---|---|---|
| `electron` | `^34.2.0` | Desktop runtime, native dialogs, `printToPDF`, file associations |
| `electron-builder` | `^25.1.8` | Packaging Windows one-click NSIS `.exe` / macOS / Linux installers |
| `vite` | `^6.0.7` | Fast frontend dev server & production bundler |
| `@vitejs/plugin-react` | `^4.3.4` | React Fast Refresh & JSX transform for Vite |
| `typescript` | `^5.7.2` | Strict static typing for renderer and Electron main/preload |
| `vitest` | `^2.1.8` | Unit test runner |
| `concurrently` | `^9.1.2` | Runs Vite dev server and Electron simultaneously in `npm run dev` |
| `cross-env` | `^7.0.3` | Cross-platform `VITE_DEV_SERVER_URL` env passing |
| `wait-on` | `^8.0.2` | Waits for Vite server before launching Electron in dev mode |
| `@types/node`, `@types/react`, `@types/react-dom` | `^22.10.0` / `^18.3.0` | TypeScript type definitions |

---

## Installation Process

### Option A: End-User Installation (Windows One-Click Installer)
1. Locate the generated installer:
   ```text
   release/Markdown Book Viewer Setup <version>.exe
   ```
2. Double-click the `.exe` file. Because `oneClick: true` and `perMachine: false` are configured in `electron-builder.yml`, it installs silently without UAC prompts or wizard steps, adds Desktop & Start Menu shortcuts, and opens **Markdown Book Viewer**.
3. **Open `.md` files directly from Windows Explorer**:
   - The installer registers `.md`, `.markdown`, and `.mdx` file associations.
   - Double-click any `.md` file in Explorer (or right-click → **Open with → Markdown Book Viewer** → **Always**) to open that file and its parent folder directly inside the app.

### Option B: Developer Setup from Source
**Prerequisites:** Node.js `>= 20` and `npm`.

```powershell
# 1. Install all dependencies
npm install

# 2. Run development mode (Vite + Electron)
npm run dev

# 3. Run unit tests & typechecking
npm test
npm run typecheck
```

---

## Windows EXE Creation & App Update Workflow

### Build Commands
| Command | What It Does |
|---|---|
| `npm run build` | Builds production renderer (`dist/`) via Vite and Electron main/preload (`dist-electron/`) via `tsc` |
| `npm run dist:win` | Runs `npm run build` and packages a Windows one-click NSIS installer into `release/` |
| `npm run dist` | Packages installers using default `electron-builder` targets |
| `npm run release:update` | Runs [`scripts/build-update.mjs`](scripts/build-update.mjs): auto-bumps patch version (`1.0.0` → `1.0.1`), runs `npm run build`, and builds the new `release/Markdown Book Viewer Setup <version>.exe` |

> **Important `electron-builder.yml` notes for Windows:**
> - `win.signAndEditExecutable: false` prevents Windows non-admin `winCodeSign` symlink extraction errors when building unsigned installers.
> - `nsis.oneClick: true` and `nsis.perMachine: false` ensure seamless one-click installs and in-place updates.
> - `fileAssociations` registers `.md`, `.markdown`, and `.mdx`.

### Updating an Already-Installed App After Modifying Code
1. Edit your source files and verify tests/types (`npm test` && `npm run typecheck`).
2. Generate a new versioned Windows installer:
   ```powershell
   npm run release:update
   ```
   *(Pass `--no-bump` if you want to rebuild without incrementing the version number: `node scripts/build-update.mjs --no-bump`.)*
3. In your **already-installed Windows app**:
   - Open **Help → Check / Install App Update...** (or click the **🔄 Update vX.Y.Z** button in the top bar when detected automatically).
   - Point **Release / Installers Folder** once to your project's `release/` directory (saved permanently in `workspace.json`). You can also set **Source Code Folder** to trigger `🔨 Build New .exe` directly from inside the app.
   - Click **🚀 Install Update & Relaunch** — the app launches the new one-click NSIS `.exe`, closes gracefully, updates in-place, and relaunches the new version.
