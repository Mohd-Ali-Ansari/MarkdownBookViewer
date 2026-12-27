import React, { useEffect } from "react";
import { CodeConfig } from "../../types/book";
import { domToMarkdown } from "../../utils/domToMarkdown";
import { parseMarkdown } from "../../utils/markdownParser";
import { renderMermaidBlocks } from "../../utils/mermaidRenderer";

interface RichPreviewProps {
  markdown: string;
  bookId: string | null;
  chapterRelPath?: string | null;
  codeConfig: CodeConfig;
  refreshKey?: number;
  assetBaseUrl?: string;
  previewRef: React.RefObject<HTMLDivElement>;
  onSyncFromPreview: (nextMarkdown: string, pushForce?: boolean) => void;
  onPasteOrDropImage: (file: File) => Promise<void>;
  onEditDiagram: (svgRelPath: string) => void;
  onDeleteFigure: (relSrc: string) => void;
  onJumpToSourceSnippet: (snippet: string, lineNumber?: number, clickedWord?: string) => void;
  onOpenImageLightbox: (src: string) => void;
}

export const RichPreview: React.FC<RichPreviewProps> = ({
  markdown,
  bookId,
  chapterRelPath,
  codeConfig,
  refreshKey = 0,
  assetBaseUrl = "",
  previewRef,
  onSyncFromPreview,
  onPasteOrDropImage,
  onEditDiagram,
  onDeleteFigure,
  onJumpToSourceSnippet,
  onOpenImageLightbox,
}) => {
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    // Do not clobber DOM while user is actively typing inside contenteditable preview
    if (document.activeElement === el || el.contains(document.activeElement)) {
      return;
    }
    if (!markdown.trim()) {
      el.innerHTML =
        '<p class="preview-placeholder">Click anywhere here to start writing Markdown directly in formatted view...</p>';
    } else {
      el.innerHTML = parseMarkdown(markdown, { bookId, chapterRelPath, codeConfig, editable: true });
      if (refreshKey > 0) {
        el.querySelectorAll("img").forEach((img) => {
          const s = img.getAttribute("src");
          if (s && (s.startsWith("mbv-asset://") || s.includes("/asset/"))) {
            img.setAttribute("src", `${s.split("?")[0]}?v=${refreshKey}`);
          }
        });
      }
      const themeAttr = document.documentElement.getAttribute("data-theme") || "dark";
      const mermaidMode = themeAttr === "light" || themeAttr === "high-contrast-light" || themeAttr === "sepia" ? "light" : "dark";
      void renderMermaidBlocks(el, mermaidMode);
    }
  }, [markdown, bookId, chapterRelPath, codeConfig, refreshKey, assetBaseUrl, previewRef]);

  const syncDom = (pushForce = false) => {
    const el = previewRef.current;
    if (!el) return;
    const placeholder = el.querySelector(".preview-placeholder");
    if (placeholder && placeholder.textContent?.trim() !== "Click anywhere here to start writing Markdown directly in formatted view...") {
      placeholder.classList.remove("preview-placeholder");
    }
    const nextMd = domToMarkdown(el);
    onSyncFromPreview(nextMd, pushForce);
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const container = previewRef.current;
    if (container) {
      const placeholder = container.querySelector(".preview-placeholder");
      if (placeholder) {
        container.innerHTML = "<p><br></p>";
        const p = container.querySelector("p");
        if (p) {
          const range = document.createRange();
          range.setStart(p, 0);
          range.collapse(true);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
        container.focus();
        return;
      }
      if (target === container) {
        container.focus();
        const sel = window.getSelection();
        if (sel && sel.rangeCount === 0) {
          let lastBlock = container.lastElementChild;
          if (!lastBlock) {
            container.innerHTML = "<p><br></p>";
            lastBlock = container.lastElementChild;
          }
          if (lastBlock) {
            const range = document.createRange();
            range.selectNodeContents(lastBlock);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }
      }
    }
    const copyBtn = target.closest(".code-copy-btn") as HTMLElement | null;
    if (copyBtn) {
      e.preventDefault();
      e.stopPropagation();
      const code = copyBtn.getAttribute("data-code") || "";
      navigator.clipboard.writeText(code);
      copyBtn.textContent = "Copied!";
      setTimeout(() => {
        copyBtn.textContent = "Copy";
      }, 1400);
      return;
    }

    const editBtn = target.closest(".diagram-edit-btn") as HTMLElement | null;
    if (editBtn) {
      e.preventDefault();
      e.stopPropagation();
      const svgPath = editBtn.getAttribute("data-diagram-svg");
      if (svgPath) onEditDiagram(svgPath);
      return;
    }

    const delBtn = target.closest(".figure-delete-btn") as HTMLElement | null;
    if (delBtn) {
      e.preventDefault();
      e.stopPropagation();
      const relSrc = delBtn.getAttribute("data-delete-src");
      if (relSrc) onDeleteFigure(relSrc);
      return;
    }

    if (target.tagName === "IMG") {
      // Allow Ctrl+Click or direct click on non-linked image to open lightbox; linked images follow <a>
      const parentLink = target.closest("a");
      if (parentLink) return;
      const src = (target as HTMLImageElement).src;
      if (src) onOpenImageLightbox(src);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rawTarget = e.target as Node;
    const target = (rawTarget.nodeType === Node.TEXT_NODE ? rawTarget.parentElement : rawTarget) as Element | null;
    if (!target) return;

    let block = target.closest(
      "[data-line], .code-line, .code-block-wrapper, .mermaid-block, .math-block, .table-container, figure, h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, tr, td, th"
    ) as HTMLElement | null;

    // If user double-clicked empty gap/padding inside preview container, pick the nearest block by Y coordinate
    if ((!block || block === previewRef.current) && previewRef.current) {
      const clickY = e.clientY;
      const children = Array.from(previewRef.current.querySelectorAll("[data-line]")) as HTMLElement[];
      let bestDist = Infinity;
      for (const ch of children) {
        const rect = ch.getBoundingClientRect();
        const dist = clickY < rect.top ? rect.top - clickY : clickY > rect.bottom ? clickY - rect.bottom : 0;
        if (dist < bestDist) {
          bestDist = dist;
          block = ch;
        }
      }
    }

    const lineEl = block?.closest("[data-line]") as HTMLElement | null;
    const lineAttr = block?.getAttribute("data-line") || lineEl?.getAttribute("data-line");
    const lineNumber = lineAttr ? Number(lineAttr) : undefined;
    const clickedWord = (window.getSelection()?.toString() || "").trim();
    const snippet = (block?.textContent || target.textContent || "").trim().slice(0, 80);
    if (lineNumber || snippet) {
      onJumpToSourceSnippet(snippet, lineNumber, clickedWord);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      document.execCommand("insertText", false, "    ");
      syncDom(true);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith("image/"));
    if (imgItem) {
      e.preventDefault();
      e.stopPropagation();
      const file = imgItem.getAsFile();
      if (file) await onPasteOrDropImage(file);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files || []);
    const imgFile = files.find((f) => f.type.startsWith("image/"));
    if (imgFile) {
      e.preventDefault();
      e.stopPropagation();
      await onPasteOrDropImage(imgFile);
    }
  };

  return (
    <div
      ref={previewRef}
      className="md-preview-container"
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      title="Click anywhere to edit directly in formatted view"
      onInput={() => syncDom(false)}
      onChange={(e) => {
        if ((e.target as HTMLElement).getAttribute("type") === "checkbox") {
          syncDom(true);
        }
      }}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onDrop={handleDrop}
    />
  );
};
