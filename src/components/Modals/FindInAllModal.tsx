import React, { useMemo, useState } from "react";
import { ChapterData } from "../../types/book";

interface FindInAllModalProps {
  chapters: ChapterData[];
  onJumpToMatch: (relPath: string, offset: number, length: number) => void;
  onReplaceAllInBook: (query: string, replacement: string, caseSensitive: boolean) => Promise<number>;
  onClose: () => void;
}

interface SearchHit {
  relPath: string;
  chapterTitle: string;
  lineNum: number;
  lineText: string;
  offset: number;
  length: number;
}

export const FindInAllModal: React.FC<FindInAllModalProps> = ({
  chapters,
  onJumpToMatch,
  onReplaceAllInBook,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const hits: SearchHit[] = useMemo(() => {
    const q = query;
    if (!q) return [];
    const needle = caseSensitive ? q : q.toLowerCase();
    const results: SearchHit[] = [];

    for (const ch of chapters) {
      const content = ch.content || "";
      const haystack = caseSensitive ? content : content.toLowerCase();
      let pos = 0;
      while ((pos = haystack.indexOf(needle, pos)) !== -1) {
        const before = content.slice(0, pos);
        const lineNum = before.split("\n").length;
        const lineStart = before.lastIndexOf("\n") + 1;
        const nextNl = content.indexOf("\n", pos);
        const lineEnd = nextNl === -1 ? content.length : nextNl;
        results.push({
          relPath: ch.relPath,
          chapterTitle: ch.title || ch.name,
          lineNum,
          lineText: content.slice(lineStart, lineEnd).trim(),
          offset: pos,
          length: q.length,
        });
        pos += q.length;
        if (results.length >= 500) break;
      }
      if (results.length >= 500) break;
    }
    return results;
  }, [chapters, query, caseSensitive]);

  const grouped = useMemo(() => {
    const map = new Map<string, SearchHit[]>();
    for (const h of hits) {
      const arr = map.get(h.relPath) || [];
      arr.push(h);
      map.set(h.relPath, arr);
    }
    return Array.from(map.entries());
  }, [hits]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ width: 760, maxHeight: "84vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>🔎 Find in All Book Files ({chapters.length} chapters)</span>
          <button className="tool-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="text"
              className="form-input"
              style={{ flex: 1 }}
              placeholder="Search across all Markdown files in this book..."
              value={query}
              autoFocus
              onChange={(e) => {
                setQuery(e.target.value);
                setStatusMsg("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") onClose();
              }}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, whiteSpace: "nowrap" }}>
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
              />
              Match Case
            </label>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="text"
              className="form-input"
              style={{ flex: 1 }}
              placeholder="Replace with..."
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
            />
            <button
              className="tool-btn tool-btn-primary"
              disabled={!query || hits.length === 0}
              onClick={async () => {
                if (!window.confirm(`Replace all ${hits.length} occurrences across ${grouped.length} file(s)?`)) {
                  return;
                }
                const count = await onReplaceAllInBook(query, replacement, caseSensitive);
                setStatusMsg(`Replaced occurrences in ${count} chapter(s).`);
              }}
            >
              Replace All in Book
            </button>
          </div>

          {statusMsg && (
            <div style={{ fontSize: 12, color: "var(--accent-green-badge)" }}>{statusMsg}</div>
          )}

          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {query ? `${hits.length} match(es) across ${grouped.length} file(s)` : "Type a query to search all files."}
          </div>

          <div style={{ flex: 1, overflowY: "auto", border: "1px solid var(--border-color)", borderRadius: 6, background: "var(--bg-app)" }}>
            {grouped.map(([relPath, fileHits]) => (
              <div key={relPath} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                <div style={{ padding: "7px 10px", background: "var(--bg-card)", fontWeight: 600, fontSize: 12.5, display: "flex", justifyContent: "space-between" }}>
                  <span>📄 {relPath}</span>
                  <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{fileHits.length} matches</span>
                </div>
                {fileHits.map((h, i) => (
                  <div
                    key={`${h.offset}-${i}`}
                    style={{
                      padding: "6px 12px",
                      fontSize: 12,
                      fontFamily: "var(--font-mono)",
                      cursor: "pointer",
                      borderTop: "1px solid var(--border-subtle)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                    className="chapter-item"
                    onClick={() => {
                      onJumpToMatch(h.relPath, h.offset, h.length);
                      onClose();
                    }}
                  >
                    <span style={{ color: "var(--accent-blue)", marginRight: 8 }}>L{h.lineNum}:</span>
                    <span>{h.lineText}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="modal-footer">
          <button className="tool-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};
