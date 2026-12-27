import React, { useEffect, useState } from "react";
import { BookEntry, ChapterMeta, IndexEntry } from "../../types/book";

interface BookSidebarProps {
  books: BookEntry[];
  activeBookId: string | null;
  chapters: ChapterMeta[];
  activeChapterPath: string | null;
  indexEntries: IndexEntry[];
  onAddBooks: () => void;
  onSelectBook: (id: string) => void;
  onRemoveBook: (id: string) => void;
  onRenameBook: (book: BookEntry) => void;
  onRevealBook: (id: string) => void;
  onCloseSidebar: () => void;
  onSelectChapter: (relPath: string) => void;
  onCreateChapter: () => void;
  onRenameChapter: (relPath: string) => void;
  onDuplicateChapter: (relPath: string) => void;
  onRemoveChapterFromWorkspace: (relPath: string) => void;
  onDeleteChapter: (relPath: string) => void;
  onRevealChapter: (relPath: string) => void;
  onReorderChapters: (orderedPaths: string[]) => void;
  onJumpToIndexEntry: (entry: IndexEntry) => void;
  onOpenIndexDesigner: () => void;
  onOpenHeaderFooter: () => void;
  onOpenFindInAll: () => void;
}

type ContextMenuState =
  | { kind: "book"; x: number; y: number; book: BookEntry }
  | { kind: "chapter"; x: number; y: number; chapter: ChapterMeta }
  | null;

export const BookSidebar: React.FC<BookSidebarProps> = ({
  books,
  activeBookId,
  chapters,
  activeChapterPath,
  indexEntries,
  onAddBooks,
  onSelectBook,
  onRemoveBook,
  onRenameBook,
  onRevealBook,
  onCloseSidebar,
  onSelectChapter,
  onCreateChapter,
  onRenameChapter,
  onDuplicateChapter,
  onRemoveChapterFromWorkspace,
  onDeleteChapter,
  onRevealChapter,
  onReorderChapters,
  onJumpToIndexEntry,
  onOpenIndexDesigner,
  onOpenHeaderFooter,
  onOpenFindInAll,
}) => {
  const [tab, setTab] = useState<"chapters" | "index">("chapters");
  const [search, setSearch] = useState("");
  const [dragPath, setDragPath] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState>(null);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);

  const filteredChapters = chapters.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.title.toLowerCase().includes(q);
  });

  const handleDropChapter = (targetPath: string) => {
    if (!dragPath || dragPath === targetPath) return;
    const currentOrder = chapters.map((c) => c.relPath);
    const fromIdx = currentOrder.indexOf(dragPath);
    const toIdx = currentOrder.indexOf(targetPath);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...currentOrder];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDragPath(null);
    onReorderChapters(next);
  };

  return (
    <aside className="sidebar">
      {/* Multi-Folder Books */}
      <div className="sidebar-section">
        <div className="sidebar-section-header">
          <span>Books (Folders)</span>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button
              className="tool-btn tool-btn-primary"
              onClick={onAddBooks}
              title="Add One or More Book Folders (Ctrl+Shift+O)"
            >
              + Folders
            </button>
            <button
              className="tool-btn"
              onClick={onCloseSidebar}
              title="Close Left Sidebar (Ctrl+\)"
              style={{ padding: "3px 6px" }}
            >
              ✕
            </button>
          </div>
        </div>
        <ul className="book-list">
          {books.length === 0 && (
            <li style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 6px" }}>
              No book folders added yet. Click "+ Folders" to begin.
            </li>
          )}
          {books.map((book) => (
            <li
              key={book.id}
              className={`book-item ${book.id === activeBookId ? "selected" : ""}`}
              onClick={() => onSelectBook(book.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setCtxMenu({ kind: "book", x: e.clientX, y: e.clientY, book });
              }}
              title={`${book.path}\n(Right-click for more options)`}
            >
              <div className="item-left">
                <span>📚</span>
                <span className="item-name">{book.name}</span>
              </div>
              <div className="item-actions">
                <button
                  type="button"
                  className="icon-mini-btn"
                  title="Rename Book"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRenameBook(book);
                  }}
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="icon-mini-btn"
                  title="Remove from Workspace"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveBook(book.id);
                  }}
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Chapters vs Index Tabs */}
      <div className="sidebar-tabs">
        <button
          className={`chip-btn ${tab === "chapters" ? "active" : ""}`}
          onClick={() => setTab("chapters")}
        >
          Chapters ({chapters.length})
        </button>
        <button
          className={`chip-btn ${tab === "index" ? "active" : ""}`}
          onClick={() => setTab("index")}
        >
          Index ({indexEntries.length})
        </button>
      </div>

      {tab === "chapters" ? (
        <>
          <div className="sidebar-search-box" style={{ display: "flex", gap: 6 }}>
            <input
              type="text"
              className="search-input"
              placeholder="Filter chapters..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              className="tool-btn"
              onClick={onOpenFindInAll}
              disabled={!activeBookId}
              title="Find in All Book Files (Ctrl+Shift+F)"
            >
              🔎
            </button>
            <button
              className="tool-btn tool-btn-primary"
              onClick={onCreateChapter}
              disabled={!activeBookId}
              title="New Markdown Chapter (Ctrl+N)"
            >
              +
            </button>
          </div>
          <ul className="chapter-list">
            {filteredChapters.map((ch, idx) => (
              <li
                key={ch.relPath}
                className={`chapter-item ${ch.relPath === activeChapterPath ? "selected" : ""}`}
                draggable={!search.trim()}
                onDragStart={() => setDragPath(ch.relPath)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropChapter(ch.relPath)}
                onClick={() => onSelectChapter(ch.relPath)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtxMenu({ kind: "chapter", x: e.clientX, y: e.clientY, chapter: ch });
                }}
                title={`${ch.relPath} (${ch.words} words)\nRight-click for Rename, Duplicate, Delete...`}
              >
                <div className="item-left">
                  <span className="drag-handle" title="Drag to reorder chapter">⋮⋮</span>
                  <span style={{ fontSize: 11, opacity: 0.6 }}>{idx + 1}.</span>
                  <span className="item-name">{ch.title || ch.name}</span>
                </div>
                <div className="item-actions">
                  <button
                    type="button"
                    className="icon-mini-btn"
                    title="Rename Chapter (F2)"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRenameChapter(ch.relPath);
                    }}
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    className="icon-mini-btn"
                    title="Remove from Workspace"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveChapterFromWorkspace(ch.relPath);
                    }}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
          <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Live Book Outline</span>
            <button className="tool-btn" onClick={onOpenIndexDesigner}>
              ⚙ Design Index
            </button>
          </div>
          <ul className="chapter-list">
            {indexEntries.length === 0 && (
              <li style={{ fontSize: 12, color: "var(--text-muted)", padding: 12 }}>
                No headings match your Index level filter.
              </li>
            )}
            {indexEntries.map((entry, idx) => (
              <li
                key={`${entry.anchor}-${idx}`}
                className="chapter-item"
                style={{ paddingLeft: 10 + entry.depth * 14 }}
                onClick={() => onJumpToIndexEntry(entry)}
                title={entry.chapterRelPath}
              >
                <div className="item-left">
                  {entry.label && (
                    <span style={{ color: "var(--accent-blue)", fontFamily: "var(--font-mono)", fontSize: 11 }}>
                      {entry.label}
                    </span>
                  )}
                  <span className="item-name" style={{ fontWeight: entry.kind === "chapter" ? 600 : 400 }}>
                    {entry.text}
                  </span>
                </div>
                {entry.pageNumber !== undefined && (
                  <span style={{ fontSize: 10.5, fontFamily: "var(--font-mono)", color: "var(--text-muted)", flexShrink: 0 }}>
                    p.{entry.pageNumber}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          className="context-menu"
          style={{
            left: Math.min(ctxMenu.x, window.innerWidth - 220),
            top: Math.min(ctxMenu.y, window.innerHeight - 240),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {ctxMenu.kind === "book" ? (
            <>
              <button
                className="context-menu-item"
                onClick={() => {
                  onSelectBook(ctxMenu.book.id);
                  setCtxMenu(null);
                  onCreateChapter();
                }}
              >
                <span>📄 New Chapter...</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  const targetBook = ctxMenu.book;
                  setCtxMenu(null);
                  onRenameBook(targetBook);
                }}
              >
                <span>✎ Rename Book</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  onRevealBook(ctxMenu.book.id);
                  setCtxMenu(null);
                }}
              >
                <span>📂 Reveal in Explorer</span>
              </button>
              <div className="context-menu-divider" />
              <button
                className="context-menu-item"
                onClick={() => {
                  onSelectBook(ctxMenu.book.id);
                  setCtxMenu(null);
                  onOpenIndexDesigner();
                }}
              >
                <span>📑 Index Settings...</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  onSelectBook(ctxMenu.book.id);
                  setCtxMenu(null);
                  onOpenHeaderFooter();
                }}
              >
                <span>🧩 Header & Footer...</span>
              </button>
              <div className="context-menu-divider" />
              <button
                className="context-menu-item danger"
                onClick={() => {
                  setCtxMenu(null);
                  onRemoveBook(ctxMenu.book.id);
                }}
              >
                <span>✕ Remove from Workspace</span>
              </button>
            </>
          ) : (
            <>
              <button
                className="context-menu-item"
                onClick={() => {
                  onSelectChapter(ctxMenu.chapter.relPath);
                  setCtxMenu(null);
                }}
              >
                <span>📖 Open Chapter</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  const p = ctxMenu.chapter.relPath;
                  setCtxMenu(null);
                  onRenameChapter(p);
                }}
              >
                <span>✎ Rename Chapter</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  const p = ctxMenu.chapter.relPath;
                  setCtxMenu(null);
                  onDuplicateChapter(p);
                }}
              >
                <span>⧉ Duplicate Chapter</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  navigator.clipboard.writeText(ctxMenu.chapter.relPath);
                  setCtxMenu(null);
                }}
              >
                <span>📋 Copy Relative Path</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  onRevealChapter(ctxMenu.chapter.relPath);
                  setCtxMenu(null);
                }}
              >
                <span>📂 Reveal in Explorer</span>
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  const p = ctxMenu.chapter.relPath;
                  setCtxMenu(null);
                  onRemoveChapterFromWorkspace(p);
                }}
              >
                <span>✕ Remove from Workspace</span>
              </button>
              <div className="context-menu-divider" />
              <button
                className="context-menu-item danger"
                onClick={() => {
                  const ch = ctxMenu.chapter;
                  setCtxMenu(null);
                  if (window.confirm(`Delete "${ch.relPath}" from disk?`)) {
                    onDeleteChapter(ch.relPath);
                  }
                }}
              >
                <span>🗑 Delete Chapter</span>
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
};
