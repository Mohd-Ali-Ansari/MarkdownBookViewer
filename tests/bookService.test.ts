import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BookService, naturalCompare, resolveSafeBookPath } from "../electron/services/bookService";
import { WorkspaceService } from "../electron/services/workspaceService";

describe("bookService", () => {
  it("sorts chapter filenames naturally (2 before 10)", () => {
    const items = ["10_end.md", "2_middle.md", "1_start.md"];
    expect(items.sort(naturalCompare)).toEqual(["1_start.md", "2_middle.md", "10_end.md"]);
  });

  it("prevents path traversal outside book folder", () => {
    const root = path.join(os.tmpdir(), "mbv_safe_root");
    expect(() => resolveSafeBookPath(root, "../../etc/passwd")).toThrow();
  });

  it("adds book folder, creates/reads/saves/reorders chapters atomically", () => {
    const tmpUserDir = fs.mkdtempSync(path.join(os.tmpdir(), "mbv-user-"));
    const tmpBookDir = fs.mkdtempSync(path.join(os.tmpdir(), "mbv-book-"));

    try {
      const ws = new WorkspaceService(tmpUserDir);
      const bs = new BookService(ws);

      const { book } = ws.addBook(tmpBookDir, "Test Book");
      bs.createChapter(book.id, "01_first.md", "# First Chapter\nHello");
      bs.createChapter(book.id, "02_second.md", "# Second Chapter\nWorld");

      let chapters = bs.listChapters(book.id);
      expect(chapters.map((c) => c.relPath)).toEqual(["01_first.md", "02_second.md"]);

      bs.reorderChapters(book.id, ["02_second.md", "01_first.md"]);
      chapters = bs.listChapters(book.id);
      expect(chapters.map((c) => c.relPath)).toEqual(["02_second.md", "01_first.md"]);

      bs.saveChapter(book.id, "01_first.md", "# Updated\nContent");
      expect(bs.readChapter(book.id, "01_first.md").content).toBe("# Updated\nContent");

      const dup = bs.duplicateChapter(book.id, "01_first.md");
      expect(dup.relPath).toBe("01_first_copy.md");

      const renamed = bs.renameChapter(book.id, "01_first_copy.md", "01_renamed.md");
      expect(renamed.relPath).toBe("01_renamed.md");

      bs.removeChapterFromWorkspace(book.id, "01_renamed.md");
      expect(bs.listChapters(book.id).map((c) => c.relPath)).not.toContain("01_renamed.md");
      expect(fs.existsSync(path.join(tmpBookDir, "01_renamed.md"))).toBe(true);

      bs.deleteChapter(book.id, "01_renamed.md");
      expect(fs.existsSync(path.join(tmpBookDir, "01_renamed.md"))).toBe(false);
    } finally {
      fs.rmSync(tmpUserDir, { recursive: true, force: true });
      fs.rmSync(tmpBookDir, { recursive: true, force: true });
    }
  });
});
