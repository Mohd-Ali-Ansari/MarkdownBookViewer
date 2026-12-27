import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { applyTextareaTab } from "../../utils/formattingActions";

interface SourceEditorProps {
  value: string;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  onChange: (nextVal: string, pushForce?: boolean) => void;
  onPasteOrDropImage: (file: File) => Promise<void>;
  onJumpToPreviewLine?: (lineText: string, lineNumber: number) => void;
}

export const SourceEditor: React.FC<SourceEditorProps> = ({
  value,
  textareaRef,
  onChange,
  onPasteOrDropImage,
  onJumpToPreviewLine,
}) => {
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const [lineHeights, setLineHeights] = useState<number[]>([]);

  const recomputeGutter = () => {
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!ta || !mirror) return;

    mirror.style.width = `${ta.clientWidth}px`;
    const lines = (value || "").split("\n");
    const heights: number[] = [];

    // Measure wrapped height per logical line
    mirror.innerHTML = "";
    const frag = document.createDocumentFragment();
    const divs: HTMLDivElement[] = [];
    for (const line of lines) {
      const d = document.createElement("div");
      d.textContent = line.length > 0 ? line : "\u200b";
      frag.appendChild(d);
      divs.push(d);
    }
    mirror.appendChild(frag);
    for (const d of divs) {
      heights.push(d.getBoundingClientRect().height || 21.6);
    }
    setLineHeights(heights);
  };

  useLayoutEffect(() => {
    recomputeGutter();
  }, [value]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const ro = new ResizeObserver(() => recomputeGutter());
    ro.observe(ta);
    return () => ro.disconnect();
  }, [value]);

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const res = applyTextareaTab(ta.value, ta.selectionStart, ta.selectionEnd, e.shiftKey);
      onChange(res.value, true);
      requestAnimationFrame(() => {
        ta.selectionStart = res.selectionStart;
        ta.selectionEnd = res.selectionEnd;
      });
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith("image/"));
    if (imgItem) {
      e.preventDefault();
      e.stopPropagation();
      const file = imgItem.getAsFile();
      if (file) await onPasteOrDropImage(file);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.dataTransfer?.files || []);
    const imgFile = files.find((f) => f.type.startsWith("image/"));
    if (imgFile) {
      e.preventDefault();
      e.stopPropagation();
      await onPasteOrDropImage(imgFile);
    }
  };

  const linesCount = Math.max(1, (value || "").split("\n").length);

  return (
    <div className="md-editor-container">
      <div
        className="line-numbers-gutter"
        ref={gutterRef}
        onClick={() => textareaRef.current?.focus()}
      >
        {Array.from({ length: linesCount }, (_, i) => (
          <span
            key={i}
            className="gutter-line"
            style={{ height: lineHeights[i] ? `${lineHeights[i]}px` : undefined }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        className="md-textarea"
        value={value}
        placeholder="Type or paste Markdown here... Paste images with Ctrl+V (autosaves automatically)"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onDrop={handleDrop}
        onDoubleClick={() => {
          if (!onJumpToPreviewLine || !textareaRef.current) return;
          const ta = textareaRef.current;
          const pos = ta.selectionStart;
          const lineStart = pos === 0 ? 0 : value.lastIndexOf("\n", pos - 1) + 1;
          const nextNl = value.indexOf("\n", pos);
          const lineEnd = nextNl === -1 ? value.length : nextNl;
          const lineText = value.slice(lineStart, lineEnd).trim();
          const lineNumber = value.slice(0, pos).split("\n").length;
          onJumpToPreviewLine(lineText, lineNumber);
        }}
      />
      <div ref={mirrorRef} className="md-mirror" aria-hidden="true" />
    </div>
  );
};
