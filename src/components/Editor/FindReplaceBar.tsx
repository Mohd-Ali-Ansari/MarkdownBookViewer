import React, { useEffect, useState } from "react";

interface FindReplaceBarProps {
  isOpen: boolean;
  text: string;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  onReplaceText: (nextText: string) => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  isOpen,
  text,
  textareaRef,
  onReplaceText,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matches, setMatches] = useState<Array<{ start: number; end: number }>>([]);
  const [currentIdx, setCurrentIdx] = useState(-1);

  useEffect(() => {
    if (!query) {
      setMatches([]);
      setCurrentIdx(-1);
      return;
    }
    const haystack = caseSensitive ? text : text.toLowerCase();
    const needle = caseSensitive ? query : query.toLowerCase();
    const found: Array<{ start: number; end: number }> = [];
    let pos = 0;
    while ((pos = haystack.indexOf(needle, pos)) !== -1) {
      found.push({ start: pos, end: pos + query.length });
      pos += query.length;
    }
    setMatches(found);
    setCurrentIdx(found.length > 0 ? 0 : -1);
  }, [query, text, caseSensitive]);

  const scrollAndSelectMatch = (idx: number) => {
    const m = matches[idx];
    const ta = textareaRef.current;
    if (!m || !ta) return;

    // Measure exact wrapped Y-offset using a temporary mirror div
    const style = window.getComputedStyle(ta);
    const mirror = document.createElement("div");
    mirror.style.position = "absolute";
    mirror.style.visibility = "hidden";
    mirror.style.pointerEvents = "none";
    mirror.style.width = `${ta.clientWidth}px`;
    mirror.style.fontFamily = style.fontFamily;
    mirror.style.fontSize = style.fontSize;
    mirror.style.lineHeight = style.lineHeight;
    mirror.style.padding = style.padding;
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.overflowWrap = "anywhere";
    mirror.style.wordBreak = "break-word";
    mirror.style.boxSizing = "border-box";

    const beforeText = text.slice(0, m.start);
    mirror.textContent = beforeText;
    const marker = document.createElement("span");
    marker.textContent = text.slice(m.start, m.end) || "\u200b";
    mirror.appendChild(marker);
    document.body.appendChild(mirror);

    const targetTop = marker.offsetTop;
    document.body.removeChild(mirror);

    ta.focus();
    ta.setSelectionRange(m.start, m.end);
    ta.scrollTop = Math.max(0, targetTop - ta.clientHeight / 3);
  };

  if (!isOpen) return null;

  return (
    <div className="find-replace-bar">
      <div className="find-inputs">
        <div className="find-field">
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Find:</span>
          <input
            type="text"
            className="find-input"
            placeholder="Search text..."
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length > 0) {
                e.preventDefault();
                const next = e.shiftKey
                  ? (currentIdx - 1 + matches.length) % matches.length
                  : (currentIdx + 1) % matches.length;
                setCurrentIdx(next);
                scrollAndSelectMatch(next);
              } else if (e.key === "Escape") {
                onClose();
              }
            }}
          />
          <span className="find-counter">
            {matches.length > 0 ? `${currentIdx + 1}/${matches.length}` : "0/0"}
          </span>
          <button
            className="find-btn"
            title="Previous match (Shift+Enter)"
            onClick={() => {
              if (matches.length === 0) return;
              const prev = (currentIdx - 1 + matches.length) % matches.length;
              setCurrentIdx(prev);
              scrollAndSelectMatch(prev);
            }}
          >
            ▲
          </button>
          <button
            className="find-btn"
            title="Next match (Enter)"
            onClick={() => {
              if (matches.length === 0) return;
              const next = (currentIdx + 1) % matches.length;
              setCurrentIdx(next);
              scrollAndSelectMatch(next);
            }}
          >
            ▼
          </button>
        </div>

        <div className="replace-field">
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Replace:</span>
          <input
            type="text"
            className="find-input"
            placeholder="Replace with..."
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
          />
          <button
            className="find-btn"
            onClick={() => {
              if (currentIdx < 0 || currentIdx >= matches.length) return;
              const m = matches[currentIdx];
              onReplaceText(text.slice(0, m.start) + replacement + text.slice(m.end));
            }}
          >
            Replace
          </button>
          <button
            className="find-btn"
            onClick={() => {
              if (!query) return;
              const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const re = new RegExp(escaped, caseSensitive ? "g" : "gi");
              onReplaceText(text.replace(re, replacement));
            }}
          >
            Replace All
          </button>
        </div>
      </div>

      <div className="find-options">
        <label style={{ fontSize: 11.5, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(e) => setCaseSensitive(e.target.checked)}
          />
          Match Case
        </label>
        <button className="find-btn" onClick={onClose}>✕</button>
      </div>
    </div>
  );
};
