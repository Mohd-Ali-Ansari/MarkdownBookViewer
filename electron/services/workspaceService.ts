import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BookConfig, BookEntry, ThemeName, UiPreferences, WorkspaceConfig } from "../types";

export const BOOK_CONFIG_FILENAME = ".book_config.json";

export const DEFAULT_WORKSPACE: WorkspaceConfig = {
  books: [],
  activeBookId: null,
  theme: "dark",
  uiPreferences: {
    editorFontSize: 13.5,
    previewFontSize: 14.5,
    lineHeight: 1.65,
    fontFamily: "system",
  },
  updateReleaseDir: "",
  sourceProjectDir: "",
};

export const DEFAULT_BOOK_CONFIG: BookConfig = {
  title: "",
  author: "",
  subtitle: "",
  chapterOrder: [],
  excludedChapters: [],
  includeSubfolders: true,
  indexConfig: {
    enabled: true,
    title: "Table of Contents",
    minLevel: 1,
    maxLevel: 3,
    includeChapters: true,
    numberingStyle: "decimal",
  },
  codeConfig: {
    showLineNumbers: true,
    startLine: 1,
    alwaysWrap: true,
  },
  headerFooter: {
    enabled: true,
    headerEnabled: true,
    footerEnabled: true,
    hideOnFirstPage: true,
    differentOddEven: false,
    showDivider: true,
    header: {
      left: "{{book_title}}",
      center: "",
      right: "{{chapter_title}}",
    },
    footer: {
      left: "{{date}}",
      center: "",
      right: "Page {{page}} of {{total_pages}}",
    },
    customScript: "",
  },
  pageConfig: {
    pageSize: "A4",
    orientation: "portrait",
    marginTop: 12,
    marginBottom: 12,
    marginLeft: 12,
    marginRight: 12,
    fontSize: 13,
    lineHeight: 1.55,
  },
  mermaidConfig: {
    minHeightPx: 110,
    buckets: [
      { maxNodes: 9, maxCompressionPercent: 50 },
      { maxNodes: 25, maxCompressionPercent: 35 },
      { maxNodes: null, maxCompressionPercent: 35 },
    ],
  },
};

export function atomicWriteFileSync(targetPath: string, data: string | Buffer): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(dir, `.${path.basename(targetPath)}.tmp_${process.pid}_${Date.now()}`);
  try {
    fs.writeFileSync(tempPath, data);
    fs.renameSync(tempPath, targetPath);
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // ignore cleanup failure
      }
    }
    throw err;
  }
}

function deepMerge<T extends Record<string, any>>(base: T, override: Partial<T> | undefined): T {
  const result: any = structuredClone(base);
  if (!override || typeof override !== "object") return result;
  for (const [key, val] of Object.entries(override)) {
    if (val && typeof val === "object" && !Array.isArray(val) && result[key] && typeof result[key] === "object" && !Array.isArray(result[key])) {
      result[key] = deepMerge(result[key], val);
    } else if (val !== undefined) {
      result[key] = structuredClone(val);
    }
  }
  return result;
}

export class WorkspaceService {
  private workspaceFile: string;

  constructor(userDataDir: string) {
    this.workspaceFile = path.join(userDataDir, "workspace.json");
  }

  loadWorkspace(): WorkspaceConfig {
    if (!fs.existsSync(this.workspaceFile)) {
      return structuredClone(DEFAULT_WORKSPACE);
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.workspaceFile, "utf-8"));
      const ws = deepMerge(DEFAULT_WORKSPACE, parsed);
      ws.books = (ws.books || []).map((b) => ({
        ...b,
        exists: fs.existsSync(b.path) && fs.statSync(b.path).isDirectory(),
      }));
      return ws;
    } catch {
      return structuredClone(DEFAULT_WORKSPACE);
    }
  }

  saveWorkspace(ws: WorkspaceConfig): void {
    const validThemes: ThemeName[] = ["dark", "light", "high-contrast", "high-contrast-light", "sepia"];
    const clean: WorkspaceConfig = {
      books: (ws.books || []).map((b) => ({ id: b.id, name: b.name, path: b.path })),
      activeBookId: ws.activeBookId ?? null,
      theme: validThemes.includes(ws.theme) ? ws.theme : "dark",
      uiPreferences: ws.uiPreferences || structuredClone(DEFAULT_WORKSPACE.uiPreferences),
    };
    atomicWriteFileSync(this.workspaceFile, JSON.stringify(clean, null, 2));
  }

  addBook(folderPath: string, name?: string): { book: BookEntry; workspace: WorkspaceConfig } {
    const resolved = path.resolve(folderPath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Folder does not exist: ${folderPath}`);
    }

    const ws = this.loadWorkspace();
    const existing = ws.books.find((b) => path.resolve(b.path) === resolved);
    if (existing) {
      ws.activeBookId = existing.id;
      this.saveWorkspace(ws);
      return { book: existing, workspace: this.loadWorkspace() };
    }

    const id = `bk_${crypto.randomBytes(4).toString("hex")}`;
    const bookName = (name || path.basename(resolved) || "Untitled Book").trim();
    const entry: BookEntry = { id, name: bookName, path: resolved, exists: true };
    ws.books.push(entry);
    ws.activeBookId = id;
    this.saveWorkspace(ws);

    const cfg = this.getBookConfig(id);
    if (!cfg.title) {
      cfg.title = bookName;
      this.saveBookConfig(id, cfg);
    }

    return { book: entry, workspace: this.loadWorkspace() };
  }

  removeBook(bookId: string): WorkspaceConfig {
    const ws = this.loadWorkspace();
    ws.books = ws.books.filter((b) => b.id !== bookId);
    if (ws.activeBookId === bookId) {
      ws.activeBookId = ws.books[0]?.id ?? null;
    }
    this.saveWorkspace(ws);
    return this.loadWorkspace();
  }

  renameBook(bookId: string, newName: string): WorkspaceConfig {
    const ws = this.loadWorkspace();
    const book = ws.books.find((b) => b.id === bookId);
    if (!book) throw new Error(`Book not found: ${bookId}`);
    book.name = newName.trim() || book.name;
    this.saveWorkspace(ws);
    const cfg = this.getBookConfig(bookId);
    cfg.title = book.name;
    this.saveBookConfig(bookId, cfg);
    return this.loadWorkspace();
  }

  setActiveBook(bookId: string | null): void {
    const ws = this.loadWorkspace();
    ws.activeBookId = bookId;
    this.saveWorkspace(ws);
  }

  setTheme(theme: ThemeName): void {
    const ws = this.loadWorkspace();
    ws.theme = theme;
    this.saveWorkspace(ws);
  }

  setUiPreferences(prefs: Partial<UiPreferences>): WorkspaceConfig {
    const ws = this.loadWorkspace();
    ws.uiPreferences = { ...ws.uiPreferences, ...prefs };
    this.saveWorkspace(ws);
    return this.loadWorkspace();
  }

  setUpdatePaths(updateReleaseDir?: string, sourceProjectDir?: string): WorkspaceConfig {
    const ws = this.loadWorkspace();
    if (updateReleaseDir !== undefined) ws.updateReleaseDir = updateReleaseDir;
    if (sourceProjectDir !== undefined) ws.sourceProjectDir = sourceProjectDir;
    this.saveWorkspace(ws);
    return this.loadWorkspace();
  }

  getBookRoot(bookId: string): string {
    const ws = this.loadWorkspace();
    const book = ws.books.find((b) => b.id === bookId);
    if (!book) throw new Error(`Book not found: ${bookId}`);
    const resolved = path.resolve(book.path);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Book folder missing on disk: ${resolved}`);
    }
    return resolved;
  }

  getBookConfig(bookId: string): BookConfig {
    const root = this.getBookRoot(bookId);
    const cfgPath = path.join(root, BOOK_CONFIG_FILENAME);
    let cfg = structuredClone(DEFAULT_BOOK_CONFIG);
    if (fs.existsSync(cfgPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
        cfg = deepMerge(DEFAULT_BOOK_CONFIG, raw);
      } catch {
        // use default
      }
    }
    if (!cfg.title) {
      const ws = this.loadWorkspace();
      const b = ws.books.find((x) => x.id === bookId);
      if (b) cfg.title = b.name;
    }
    return cfg;
  }

  saveBookConfig(bookId: string, partial: Partial<BookConfig>): BookConfig {
    const root = this.getBookRoot(bookId);
    const current = this.getBookConfig(bookId);
    const merged = deepMerge(current, partial);
    atomicWriteFileSync(path.join(root, BOOK_CONFIG_FILENAME), JSON.stringify(merged, null, 2));
    return merged;
  }
}
