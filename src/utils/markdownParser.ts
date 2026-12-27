import hljs from "highlight.js/lib/common";
import katex from "katex";
import { CodeConfig } from "../types/book";

export interface ParseMarkdownOptions {
  bookId?: string | null;
  chapterIndex?: number;
  chapterRelPath?: string | null;
  codeConfig?: CodeConfig;
  editable?: boolean;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugify(text: string): string {
  const s = text.replace(/<[^>]+>/g, "").toLowerCase().replace(/[^\w\s-]/g, "").trim();
  return s.replace(/[-\s]+/g, "-") || "section";
}

let globalAssetBaseUrl = "";

export function setAssetBaseUrl(url: string) {
  globalAssetBaseUrl = (url || "").replace(/\/+$/, "");
}

export function getAssetBaseUrl(): string {
  return globalAssetBaseUrl;
}

function resolveAssetUrl(src: string, bookId?: string | null, chapterRelPath?: string | null): string {
  if (!bookId || /^(https?:|data:|blob:|mbv-asset:)/i.test(src)) {
    return src;
  }
  const clean = src.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  const effectiveRel =
    chapterRelPath && chapterRelPath.includes("/") && !clean.startsWith("assets/")
      ? `${chapterRelPath.slice(0, chapterRelPath.lastIndexOf("/"))}/${clean}`
      : clean;
  if (globalAssetBaseUrl) {
    return `${globalAssetBaseUrl}/asset/${encodeURIComponent(bookId)}/${effectiveRel}`;
  }
  return `mbv-asset://${encodeURIComponent(bookId)}/${effectiveRel}`;
}

function renderCodeBlock(
  langRaw: string,
  codeRaw: string,
  globalCodeCfg?: CodeConfig,
  sourceStartLine?: number,
  sourceEndLine?: number
): string {
  // Support optional per-block override: ```python {linenos=false}
  let lang = (langRaw || "").trim();
  let showLineNos = globalCodeCfg?.showLineNumbers ?? true;
  const startLine = globalCodeCfg?.startLine ?? 1;

  const optMatch = lang.match(/^([a-zA-Z0-9_-]*)\s*\{([^}]*)\}$/);
  if (optMatch) {
    lang = optMatch[1];
    const opts = optMatch[2];
    if (/linenos\s*=\s*false/i.test(opts)) showLineNos = false;
    if (/linenos\s*=\s*true/i.test(opts)) showLineNos = true;
  }

  const lineAttrs =
    sourceStartLine !== undefined
      ? ` data-line="${sourceStartLine}"${sourceEndLine !== undefined ? ` data-end-line="${sourceEndLine}"` : ""}`
      : "";

  const trimmed = codeRaw.replace(/\n$/, "");
  if (lang.toLowerCase() === "mermaid") {
    return (
      `<div class="mermaid-block"${lineAttrs} data-mermaid="${escapeHtml(trimmed)}" contenteditable="false">` +
      `<div class="mermaid-render">${escapeHtml(trimmed)}</div>` +
      `</div>`
    );
  }

  let highlightedHtml = "";
  try {
    if (lang && hljs.getLanguage(lang)) {
      highlightedHtml = hljs.highlight(trimmed, { language: lang }).value;
    } else {
      highlightedHtml = escapeHtml(trimmed);
    }
  } catch {
    highlightedHtml = escapeHtml(trimmed);
  }

  const lines = highlightedHtml.split("\n");
  const rowsHtml = lines
    .map((lineHtml, idx) => {
      const ln = showLineNos ? `<span class="code-ln" contenteditable="false">${startLine + idx}</span>` : "";
      const codeLineAttr = sourceStartLine !== undefined ? ` data-line="${sourceStartLine + 1 + idx}"` : "";
      return `<div class="code-line"${codeLineAttr}>${ln}<span class="code-lc">${lineHtml || " "}</span></div>`;
    })
    .join("");

  const langBadge = lang ? `<span class="code-lang-badge">${escapeHtml(lang)}</span>` : `<span class="code-lang-badge">text</span>`;
  return (
    `<div class="code-block-wrapper"${lineAttrs} data-lang="${escapeHtml(lang)}">` +
    `<div class="code-block-header" contenteditable="false">${langBadge}<button type="button" class="code-copy-btn" data-code="${escapeHtml(trimmed)}">Copy</button></div>` +
    `<div class="code-block-body ${showLineNos ? "show-ln" : ""}">` +
    `<pre><code class="${lang ? `language-${escapeHtml(lang)}` : ""}">${rowsHtml}</code></pre>` +
    `</div></div>`
  );
}

function parseInline(text: string, bookId?: string | null, chapterRelPath?: string | null): string {
  if (!text) return "";

  // Inline math: $...$ (use Private Use Area delimiters to avoid _ or * emphasis collisions)
  const inlineMaths: string[] = [];
  text = text.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$/g, (_m, tex) => {
    const id = `\uE000IM${inlineMaths.length}\uE001`;
    try {
      const rendered = katex.renderToString(tex.trim(), { displayMode: false, output: "html", throwOnError: false });
      inlineMaths.push(`<span class="math-inline" data-latex="${escapeHtml(tex.trim())}" contenteditable="false">${rendered}</span>`);
    } catch {
      inlineMaths.push(`<code>$${escapeHtml(tex)}$</code>`);
    }
    return id;
  });

  // Linked Images: [![alt](imgUrl)](linkUrl)
  const linkedImages: string[] = [];
  text = text.replace(/\[!\[([^\]]*)\]\(([^)]+)\)\]\(([^)]+)\)/g, (_m, alt, rawImgUrl, linkUrl) => {
    const id = `\uE000LI${linkedImages.length}\uE001`;
    const resolved = resolveAssetUrl(rawImgUrl.trim(), bookId, chapterRelPath);
    linkedImages.push(
      `<a href="${escapeHtml(linkUrl.trim())}" target="_blank" rel="noopener noreferrer">` +
      `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" data-rel-src="${escapeHtml(rawImgUrl.trim())}" />` +
      `</a>`
    );
    return id;
  });

  // Images: ![alt](url) — stored as placeholder so underscores in filenames aren't parsed as _italic_
  const inlineImages: string[] = [];
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, rawUrl) => {
    const id = `\uE000IMG${inlineImages.length}\uE001`;
    const cleanUrl = rawUrl.trim();
    const resolved = resolveAssetUrl(cleanUrl, bookId, chapterRelPath);
    const isDiagram = /(?:^|\/)assets\/diag_[^/]+\.svg$/i.test(cleanUrl);
    if (isDiagram) {
      inlineImages.push(
        `<span class="diagram-figure" data-diagram-svg="${escapeHtml(cleanUrl)}">` +
        `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" data-rel-src="${escapeHtml(cleanUrl)}" />` +
        `<span class="figure-actions" contenteditable="false">` +
        `<button type="button" class="diagram-edit-btn" data-diagram-svg="${escapeHtml(cleanUrl)}" title="Edit Diagram in Excalidraw">Edit Diagram</button>` +
        `<button type="button" class="figure-delete-btn" data-delete-src="${escapeHtml(cleanUrl)}" title="Remove Diagram">🗑</button>` +
        `</span>` +
        `</span>`
      );
    } else {
      inlineImages.push(
        `<span class="image-figure" data-rel-src="${escapeHtml(cleanUrl)}">` +
        `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" data-rel-src="${escapeHtml(cleanUrl)}" />` +
        `<span class="figure-actions" contenteditable="false">` +
        `<button type="button" class="figure-delete-btn" data-delete-src="${escapeHtml(cleanUrl)}" title="Remove Image">🗑</button>` +
        `</span>` +
        `</span>`
      );
    }
    return id;
  });

  // Links: [text](url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Bold: **text** or __text__
  text = text.replace(/(\*\*|__)(.*?)\1/g, "<strong>$2</strong>");

  // Strikethrough: ~~text~~
  text = text.replace(/~~(.*?)~~/g, "<del>$1</del>");

  // Highlight: ==text==
  text = text.replace(/==(.*?)==/g, "<mark>$1</mark>");

  // Superscript: ^text^
  text = text.replace(/\^([^^]+)\^/g, "<sup>$1</sup>");

  // Subscript: ~text~
  text = text.replace(/(?<!~)~([^~]+)~(?!~)/g, "<sub>$1</sub>");

  // Italic: *text* or _text_
  text = text.replace(/(\*|_)(.*?)\1/g, "<em>$2</em>");

  for (let i = 0; i < inlineMaths.length; i++) {
    text = text.replace(`\uE000IM${i}\uE001`, inlineMaths[i]);
  }
  for (let i = 0; i < linkedImages.length; i++) {
    text = text.replace(`\uE000LI${i}\uE001`, linkedImages[i]);
  }
  for (let i = 0; i < inlineImages.length; i++) {
    text = text.replace(`\uE000IMG${i}\uE001`, inlineImages[i]);
  }

  return text;
}

/**
 * Lightweight, GFM + OCR_Run extended Markdown parser with always-wrap code blocks,
 * configurable line numbers, heading anchors, and asset URL resolution.
 */
export function parseMarkdown(md: string, opts: ParseMarkdownOptions = {}): string {
  if (!md) return "";
  const { bookId, chapterIndex, chapterRelPath, codeConfig, editable = false } = opts;

  let src = md.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Fenced code blocks: ```lang {linenos=true}\n...\n```
  // Preserve exact newline count with \uE000SKIP\uE001 lines so data-line numbers stay exact
  const codeBlocks: string[] = [];
  src = src.replace(/```([^\n]*)\n([\s\S]*?)```/g, (full, langMeta, code, offset) => {
    const startLineNum = src.slice(0, offset).split("\n").length;
    const newlineCount = (full.match(/\n/g) || []).length;
    const endLineNum = startLineNum + newlineCount;
    const id = `\uE000CB${codeBlocks.length}\uE001`;
    codeBlocks.push(renderCodeBlock(langMeta, code, codeConfig, startLineNum, endLineNum));
    return id + "\n\uE000SKIP\uE001".repeat(newlineCount);
  });

  // Inline code: `code`
  const inlineCodes: string[] = [];
  src = src.replace(/`([^`\n]+)`/g, (_m, code) => {
    const id = `\uE000IC${inlineCodes.length}\uE001`;
    inlineCodes.push(`<code>${escapeHtml(code)}</code>`);
    return id;
  });

  // Block math: $$ ... $$ (supports multi-line & blank lines inside $$ while keeping line numbers)
  const blockMaths: string[] = [];
  src = src.replace(/\$\$([\s\S]*?)\$\$/g, (full, tex, offset) => {
    const startLineNum = src.slice(0, offset).split("\n").length;
    const newlineCount = (full.match(/\n/g) || []).length;
    const endLineNum = startLineNum + newlineCount;
    const id = `\uE000BM${blockMaths.length}\uE001`;
    const cleanTex = tex.trim();
    const lineAttrs = ` data-line="${startLineNum}" data-end-line="${endLineNum}"`;
    try {
      const rendered = katex.renderToString(cleanTex, { displayMode: true, output: "html", throwOnError: false });
      blockMaths.push(`<div class="math-block"${lineAttrs} data-latex="${escapeHtml(cleanTex)}" contenteditable="false">${rendered}</div>`);
    } catch {
      blockMaths.push(`<pre class="math-block"${lineAttrs}><code>${escapeHtml(cleanTex)}</code></pre>`);
    }
    return id + "\n\uE000SKIP\uE001".repeat(newlineCount);
  });

  const lines = src.split("\n");
  const out: string[] = [];
  let inList = false;
  let listType = "";
  let inBlockquote = false;
  let inTable = false;
  let tableHeaderDone = false;
  const slugCounts: Record<string, number> = {};

  const closeList = () => {
    if (inList) {
      out.push(`</${listType}>`);
      inList = false;
      listType = "";
    }
  };
  const closeBlockquote = () => {
    if (inBlockquote) {
      out.push("</blockquote>");
      inBlockquote = false;
    }
  };
  const closeTable = () => {
    if (inTable) {
      out.push("</tbody></table></div>");
      inTable = false;
      tableHeaderDone = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line === "\uE000SKIP\uE001") {
      continue;
    }

    if (line.trim().startsWith("\uE000CB") && line.trim().endsWith("\uE001")) {
      closeList();
      closeBlockquote();
      closeTable();
      out.push(line.trim());
      continue;
    }

    if (line.trim().startsWith("\uE000BM") && line.trim().endsWith("\uE001")) {
      closeList();
      closeBlockquote();
      closeTable();
      out.push(line.trim());
      continue;
    }

    const tableMatch = line.trim().match(/^\|(.+)\|$/);
    if (tableMatch) {
      closeList();
      closeBlockquote();
      const cells = tableMatch[1].split("|").map((c) => c.trim());
      const nextLine = lines[i + 1] ? lines[i + 1].trim() : "";
      const isSepNext = /^\|[\s-:]+\|$/.test(nextLine) && nextLine.includes("-");

      if (!inTable) {
        inTable = true;
        tableHeaderDone = false;
        out.push(`<div class="table-container" data-line="${i + 1}"><table><thead><tr data-line="${i + 1}">`);
        for (const cell of cells) out.push(`<th>${parseInline(cell, bookId, chapterRelPath)}</th>`);
        out.push("</tr></thead><tbody>");
        if (isSepNext) {
          i++;
          tableHeaderDone = true;
        }
        continue;
      } else {
        if (isSepNext && !tableHeaderDone) {
          i++;
          tableHeaderDone = true;
          continue;
        }
        out.push(`<tr data-line="${i + 1}">`);
        for (const cell of cells) out.push(`<td>${parseInline(cell, bookId, chapterRelPath)}</td>`);
        out.push("</tr>");
        continue;
      }
    } else {
      closeTable();
    }

    if (/^(?:<!--\s*page-?break\s*-->|<div\s+class=["']page-break["']\s*><\/div>|\\(?:newpage|pagebreak))\s*$/i.test(line.trim())) {
      closeList();
      closeBlockquote();
      out.push(`<div class="page-break-marker" data-pagebreak="true" data-line="${i + 1}" contenteditable="false"><span>— Page Break —</span></div>`);
      continue;
    }

    if (/^(?:---|\*\*\*|___)\s*$/.test(line.trim())) {
      closeList();
      closeBlockquote();
      out.push(`<hr data-line="${i + 1}" />`);
      continue;
    }

    const headerMatch = line.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?$/);
    if (headerMatch) {
      closeList();
      closeBlockquote();
      const level = headerMatch[1].length;
      const baseSlug = slugify(headerMatch[2]);
      const count = (slugCounts[baseSlug] || 0) + 1;
      slugCounts[baseSlug] = count;
      const anchor = baseSlug + (count === 1 ? "" : `-${count}`);
      const fullId = chapterIndex !== undefined ? `ch${chapterIndex}-${anchor}` : anchor;
      out.push(`<h${level} id="${escapeHtml(fullId)}" data-line="${i + 1}">${parseInline(headerMatch[2], bookId, chapterRelPath)}</h${level}>`);
      continue;
    }

    const bqMatch = line.match(/^>\s?(.*)$/);
    if (bqMatch) {
      closeList();
      if (!inBlockquote) {
        inBlockquote = true;
        out.push(`<blockquote data-line="${i + 1}">`);
      }
      out.push(`<p data-line="${i + 1}">${parseInline(bqMatch[1], bookId, chapterRelPath)}</p>`);
      continue;
    } else {
      closeBlockquote();
    }

    const ulMatch = line.match(/^(\s*)[-*+]\s+(.+)$/);
    if (ulMatch) {
      if (!inList || listType !== "ul") {
        closeList();
        inList = true;
        listType = "ul";
        out.push(`<ul data-line="${i + 1}">`);
      }
      const itemContent = ulMatch[2];
      const dis = editable ? "" : "disabled ";
      if (/^\[ \]\s+/.test(itemContent)) {
        out.push(`<li class="task-item" data-line="${i + 1}"><input type="checkbox" ${dis}/> ${parseInline(itemContent.replace(/^\[ \]\s+/, ""), bookId, chapterRelPath)}</li>`);
      } else if (/^\[x\]\s+/i.test(itemContent)) {
        out.push(`<li class="task-item" data-line="${i + 1}"><input type="checkbox" checked ${dis}/> ${parseInline(itemContent.replace(/^\[x\]\s+/i, ""), bookId, chapterRelPath)}</li>`);
      } else {
        out.push(`<li data-line="${i + 1}">${parseInline(itemContent, bookId, chapterRelPath)}</li>`);
      }
      continue;
    }

    const olMatch = line.match(/^(\s*)\d+\.\s+(.+)$/);
    if (olMatch) {
      if (!inList || listType !== "ol") {
        closeList();
        inList = true;
        listType = "ol";
        out.push(`<ol data-line="${i + 1}">`);
      }
      out.push(`<li data-line="${i + 1}">${parseInline(olMatch[2], bookId, chapterRelPath)}</li>`);
      continue;
    }

    if (line.trim() === "") {
      closeList();
      closeBlockquote();
      continue;
    }

    closeList();
    closeBlockquote();
    out.push(`<p data-line="${i + 1}">${parseInline(line, bookId, chapterRelPath)}</p>`);
  }

  closeList();
  closeBlockquote();
  closeTable();

  let html = out.join("\n");
  for (let i = 0; i < blockMaths.length; i++) {
    html = html.replace(`\uE000BM${i}\uE001`, blockMaths[i]);
  }
  for (let i = 0; i < codeBlocks.length; i++) {
    html = html.replace(`\uE000CB${i}\uE001`, codeBlocks[i]);
  }
  for (let i = 0; i < inlineCodes.length; i++) {
    html = html.replace(`\uE000IC${i}\uE001`, inlineCodes[i]);
  }
  return html;
}
