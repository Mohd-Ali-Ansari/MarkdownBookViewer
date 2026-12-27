import fs from "node:fs";
import path from "node:path";
import { ChapterData, ChapterMeta } from "../types";
import { atomicWriteFileSync, WorkspaceService } from "./workspaceService";

const IGNORED_DIRS = new Set([".git", ".hg", ".svn", ".venv", "venv", "node_modules", "__pycache__", "assets"]);

export function naturalSortKey(text: string): Array<number | string> {
  return text
    .toLowerCase()
    .split(/(\d+)/)
    .filter(Boolean)
    .map((tok) => (/^\d+$/.test(tok) ? Number(tok) : tok));
}

export function naturalCompare(a: string, b: string): number {
  const ka = naturalSortKey(a);
  const kb = naturalSortKey(b);
  const len = Math.max(ka.length, kb.length);
  for (let i = 0; i < len; i++) {
    const va = ka[i];
    const vb = kb[i];
    if (va === undefined) return -1;
    if (vb === undefined) return 1;
    if (typeof va === "number" && typeof vb === "number") {
      if (va !== vb) return va - vb;
    } else {
      const sa = String(va);
      const sb = String(vb);
      if (sa !== sb) return sa.localeCompare(sb);
    }
  }
  return 0;
}

export function extractTitleHint(content: string, fallback: string): string {
  let inFence = false;
  for (const line of content.split(/\r?\n/)) {
    const stripped = line.trim();
    if (stripped.startsWith("```") || stripped.startsWith("~~~")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = stripped.match(/^#\s+(.+)$/);
    if (m) return m[1].trim();
  }
  return fallback;
}

export function resolveSafeBookPath(bookRoot: string, relPath: string): string {
  const normalizedRoot = path.resolve(bookRoot);
  const cleanRel = (relPath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleanRel) throw new Error("Empty relative path");
  const resolved = path.resolve(normalizedRoot, cleanRel);
  const rel = path.relative(normalizedRoot, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path escapes book folder: ${relPath}`);
  }
  return resolved;
}

export class BookService {
  constructor(private workspace: WorkspaceService) {}

  private scanMarkdownFiles(root: string, includeSubfolders: boolean): Map<string, string> {
    const found = new Map<string, string>();
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (includeSubfolders && !IGNORED_DIRS.has(entry.name)) {
            walk(full);
          }
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
          const relPosix = path.relative(root, full).replace(/\\/g, "/");
          found.set(relPosix, full);
        }
      }
    };
    walk(root);
    return found;
  }

  listChapters(bookId: string): ChapterMeta[] {
    const root = this.workspace.getBookRoot(bookId);
    const cfg = this.workspace.getBookConfig(bookId);
    const found = this.scanMarkdownFiles(root, cfg.includeSubfolders);
    const excluded = new Set(cfg.excludedChapters || []);

    const orderedConfigured = (cfg.chapterOrder || []).filter((p) => found.has(p) && !excluded.has(p));
    const configuredSet = new Set(orderedConfigured);
    const remaining = Array.from(found.keys())
      .filter((k) => !configuredSet.has(k) && !excluded.has(k))
      .sort(naturalCompare);

    const orderedKeys = [...orderedConfigured, ...remaining];
    return orderedKeys.map((relPath, idx) => {
      const fullPath = found.get(relPath)!;
      const stat = fs.statSync(fullPath);
      let text = "";
      try {
        text = fs.readFileSync(fullPath, "utf-8");
      } catch {
        text = "";
      }
      const stem = path.basename(fullPath, path.extname(fullPath));
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      return {
        relPath,
        name: path.basename(fullPath),
        stem,
        title: extractTitleHint(text, stem),
        orderIndex: idx,
        words,
        sizeBytes: stat.size,
        lastModified: stat.mtimeMs,
      };
    });
  }

  readChapter(bookId: string, relPath: string): ChapterData {
    const root = this.workspace.getBookRoot(bookId);
    const fullPath = resolveSafeBookPath(root, relPath);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      throw new Error(`Chapter not found: ${relPath}`);
    }
    const content = fs.readFileSync(fullPath, "utf-8");
    const stat = fs.statSync(fullPath);
    const stem = path.basename(fullPath, path.extname(fullPath));
    const normRel = path.relative(root, fullPath).replace(/\\/g, "/");
    return {
      relPath: normRel,
      name: path.basename(fullPath),
      stem,
      title: extractTitleHint(content, stem),
      orderIndex: 0,
      words: content.trim() ? content.trim().split(/\s+/).length : 0,
      sizeBytes: stat.size,
      lastModified: stat.mtimeMs,
      content,
    };
  }

  saveChapter(bookId: string, relPath: string, content: string): { savedAt: string; sizeBytes: number } {
    const root = this.workspace.getBookRoot(bookId);
    const fullPath = resolveSafeBookPath(root, relPath);
    if (!fullPath.toLowerCase().endsWith(".md")) {
      throw new Error("Only .md files can be saved as chapters");
    }
    atomicWriteFileSync(fullPath, content);
    const now = new Date();
    const savedAt = now.toTimeString().slice(0, 8);
    return { savedAt, sizeBytes: Buffer.byteLength(content, "utf-8") };
  }

  createChapter(bookId: string, relPath: string, content?: string): ChapterData {
    const root = this.workspace.getBookRoot(bookId);
    let clean = (relPath || "").trim().replace(/\\/g, "/");
    if (!clean.toLowerCase().endsWith(".md")) clean += ".md";
    const fullPath = resolveSafeBookPath(root, clean);
    if (fs.existsSync(fullPath)) {
      throw new Error(`Chapter already exists: ${clean}`);
    }
    const initialContent = content ?? "";
    atomicWriteFileSync(fullPath, initialContent);

    const normRel = path.relative(root, fullPath).replace(/\\/g, "/");
    const cfg = this.workspace.getBookConfig(bookId);
    const nextOrder = cfg.chapterOrder.includes(normRel) ? cfg.chapterOrder : [...cfg.chapterOrder, normRel];
    const nextExcluded = (cfg.excludedChapters || []).filter((p) => p !== normRel);
    this.workspace.saveBookConfig(bookId, {
      chapterOrder: nextOrder,
      excludedChapters: nextExcluded,
    });
    return this.readChapter(bookId, normRel);
  }

  removeChapterFromWorkspace(bookId: string, relPath: string): boolean {
    const root = this.workspace.getBookRoot(bookId);
    const fullPath = resolveSafeBookPath(root, relPath);
    const normRel = path.relative(root, fullPath).replace(/\\/g, "/");
    const cfg = this.workspace.getBookConfig(bookId);
    const excluded = new Set(cfg.excludedChapters || []);
    excluded.add(normRel);
    this.workspace.saveBookConfig(bookId, {
      excludedChapters: Array.from(excluded),
      chapterOrder: cfg.chapterOrder.filter((p) => p !== normRel),
    });
    return true;
  }

  deleteChapter(bookId: string, relPath: string): boolean {
    const root = this.workspace.getBookRoot(bookId);
    const fullPath = resolveSafeBookPath(root, relPath);
    if (!fs.existsSync(fullPath)) return false;
    fs.unlinkSync(fullPath);
    const normRel = path.relative(root, fullPath).replace(/\\/g, "/");
    const cfg = this.workspace.getBookConfig(bookId);
    if (cfg.chapterOrder.includes(normRel)) {
      this.workspace.saveBookConfig(bookId, {
        chapterOrder: cfg.chapterOrder.filter((p) => p !== normRel),
      });
    }
    return true;
  }

  reorderChapters(bookId: string, order: string[]): void {
    this.workspace.saveBookConfig(bookId, { chapterOrder: order });
  }

  renameChapter(bookId: string, oldRelPath: string, newRelPath: string): ChapterData {
    const root = this.workspace.getBookRoot(bookId);
    const oldFull = resolveSafeBookPath(root, oldRelPath);
    if (!fs.existsSync(oldFull)) {
      throw new Error(`Chapter not found: ${oldRelPath}`);
    }
    let cleanNew = (newRelPath || "").trim().replace(/\\/g, "/");
    if (!cleanNew.toLowerCase().endsWith(".md")) cleanNew += ".md";
    const newFull = resolveSafeBookPath(root, cleanNew);
    if (oldFull === newFull) return this.readChapter(bookId, oldRelPath);
    if (fs.existsSync(newFull)) {
      throw new Error(`Target already exists: ${cleanNew}`);
    }
    fs.mkdirSync(path.dirname(newFull), { recursive: true });
    fs.renameSync(oldFull, newFull);

    const normOld = path.relative(root, oldFull).replace(/\\/g, "/");
    const normNew = path.relative(root, newFull).replace(/\\/g, "/");
    const cfg = this.workspace.getBookConfig(bookId);
    if (cfg.chapterOrder.includes(normOld)) {
      this.workspace.saveBookConfig(bookId, {
        chapterOrder: cfg.chapterOrder.map((p) => (p === normOld ? normNew : p)),
      });
    }
    return this.readChapter(bookId, normNew);
  }

  duplicateChapter(bookId: string, relPath: string): ChapterData {
    const root = this.workspace.getBookRoot(bookId);
    const srcFull = resolveSafeBookPath(root, relPath);
    if (!fs.existsSync(srcFull)) {
      throw new Error(`Chapter not found: ${relPath}`);
    }
    const dir = path.dirname(relPath);
    const stem = path.basename(relPath, ".md");
    let idx = 1;
    let candidate = dir === "." ? `${stem}_copy.md` : `${dir}/${stem}_copy.md`;
    while (fs.existsSync(resolveSafeBookPath(root, candidate))) {
      idx++;
      candidate = dir === "." ? `${stem}_copy_${idx}.md` : `${dir}/${stem}_copy_${idx}.md`;
    }
    const content = fs.readFileSync(srcFull, "utf-8");
    return this.createChapter(bookId, candidate, content);
  }
}
