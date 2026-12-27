import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SaveAssetResult } from "../types";
import { resolveSafeBookPath } from "./bookService";
import { atomicWriteFileSync, WorkspaceService } from "./workspaceService";

const ALLOWED_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".excalidraw"]);

export class AssetService {
  constructor(private workspace: WorkspaceService) {}

  saveAsset(
    bookId: string,
    filename: string,
    bytes: Uint8Array | Buffer,
    overwrite = false
  ): SaveAssetResult {
    const root = this.workspace.getBookRoot(bookId);
    const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
    const ext = path.extname(base).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      throw new Error(`Unsupported asset extension: ${ext}`);
    }

    const assetsDir = path.join(root, "assets");
    fs.mkdirSync(assetsDir, { recursive: true });

    let finalName = base;
    let targetPath = path.join(assetsDir, finalName);
    if (!overwrite && fs.existsSync(targetPath)) {
      const stem = path.basename(base, ext);
      finalName = `${stem}_${crypto.randomBytes(3).toString("hex")}${ext}`;
      targetPath = path.join(assetsDir, finalName);
    }

    atomicWriteFileSync(targetPath, Buffer.from(bytes));
    const relPath = `assets/${finalName}`;
    return {
      relPath,
      filename: finalName,
      url: `mbv-asset://${encodeURIComponent(bookId)}/${relPath}`,
    };
  }

  readAssetText(bookId: string, relPath: string): string {
    const target = this.resolveAssetPath(bookId, relPath);
    return fs.readFileSync(target, "utf-8");
  }

  resolveAssetPath(bookId: string, relPath: string): string {
    const root = this.workspace.getBookRoot(bookId);
    const target = resolveSafeBookPath(root, relPath);
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      return target;
    }
    // Fallback: if chapter was in a subfolder (e.g. sub/images/x.gif) and asset lives at book root (images/x.gif)
    const slashIdx = relPath.indexOf("/");
    if (slashIdx > 0) {
      const rootFallback = resolveSafeBookPath(root, relPath.slice(slashIdx + 1));
      if (fs.existsSync(rootFallback) && fs.statSync(rootFallback).isFile()) {
        return rootFallback;
      }
    }
    throw new Error(`Asset not found: ${relPath}`);
  }
}
