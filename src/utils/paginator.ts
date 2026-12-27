import { BookConfig, ChapterData, IndexEntry, PageConfig, PageSizeName } from "../types/book";
import { evaluateHeaderFooter } from "./headerFooterEval";
import { parseMarkdown } from "./markdownParser";

export const PAGE_DIMENSIONS_MM: Record<PageSizeName, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  Letter: { w: 215.9, h: 279.4 },
  Legal: { w: 215.9, h: 355.6 },
  A5: { w: 148, h: 210 },
  B5: { w: 176, h: 250 },
};

const MM_TO_PX = 96 / 25.4;

export interface PaginatedPage {
  pageNumber: number;
  totalPages: number;
  kind: "cover" | "toc" | "chapter";
  chapterTitle: string;
  fileName: string;
  chapterIndex: number;
  bodyHtml: string;
  headerHtml: string;
  footerHtml: string;
}

export interface PaginatedBookResult {
  pages: PaginatedPage[];
  updatedIndex: IndexEntry[];
  widthMm: number;
  heightMm: number;
  pageConfig: PageConfig;
}

export function getEffectivePageDimsMm(pg: PageConfig): { widthMm: number; heightMm: number } {
  const base = PAGE_DIMENSIONS_MM[pg.pageSize] || PAGE_DIMENSIONS_MM.A4;
  return pg.orientation === "landscape"
    ? { widthMm: base.h, heightMm: base.w }
    : { widthMm: base.w, heightMm: base.h };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function measureBlockSlices(
  htmlString: string,
  contentWidthPx: number,
  contentHeightPx: number,
  fontSizePx: number,
  lineHeight: number
): Array<{ html: string; anchors: string[]; manualBreakBefore?: boolean }> {
  if (typeof document === "undefined") {
    return [{ html: htmlString, anchors: [] }];
  }

  const sandbox = document.createElement("div");
  sandbox.className = "md-preview-container";
  sandbox.style.boxSizing = "border-box";
  sandbox.style.position = "fixed";
  sandbox.style.left = "-99999px";
  sandbox.style.top = "0";
  sandbox.style.width = `${contentWidthPx}px`;
  sandbox.style.height = "auto";
  sandbox.style.padding = "0";
  sandbox.style.fontSize = `${fontSizePx}px`;
  sandbox.style.lineHeight = String(lineHeight);
  sandbox.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  sandbox.style.overflow = "visible";
  sandbox.style.visibility = "hidden";
  sandbox.innerHTML = htmlString;
  document.body.appendChild(sandbox);

  const slices: Array<{ html: string; anchors: string[]; manualBreakBefore?: boolean }> = [];
  let currentNodes: string[] = [];
  let currentAnchors: string[] = [];
  let currentHeight = 0;
  let nextSliceManualBreak = false;

  const children = Array.from(sandbox.children) as HTMLElement[];
  for (const child of children) {
    if (child.classList.contains("page-break-marker") || child.getAttribute("data-pagebreak") === "true") {
      if (currentNodes.length > 0) {
        slices.push({ html: currentNodes.join("\n"), anchors: currentAnchors, manualBreakBefore: nextSliceManualBreak });
        nextSliceManualBreak = false;
      }
      currentNodes = [];
      currentAnchors = [];
      currentHeight = 0;
      nextSliceManualBreak = true;
      continue;
    }

    const rect = child.getBoundingClientRect();
    const cs = window.getComputedStyle(child);
    const mt = parseFloat(cs.marginTop) || 0;
    const mb = parseFloat(cs.marginBottom) || 0;
    let nodeHeight = rect.height + mt + mb;
    // Reserve realistic height for unloaded images and unrendered Mermaid diagrams
    if (child.querySelector("img") && rect.height < 40) {
      nodeHeight = Math.max(nodeHeight, 240);
    }
    if (child.classList.contains("mermaid-block") && rect.height < 180) {
      nodeHeight = Math.max(nodeHeight, 240);
    }

    if (currentNodes.length > 0 && currentHeight + nodeHeight > contentHeightPx) {
      slices.push({ html: currentNodes.join("\n"), anchors: currentAnchors, manualBreakBefore: nextSliceManualBreak });
      nextSliceManualBreak = false;
      currentNodes = [];
      currentAnchors = [];
      currentHeight = 0;
    }

    currentNodes.push(child.outerHTML);
    if (child.id) currentAnchors.push(child.id);
    child.querySelectorAll("[id]").forEach((el) => {
      if (el.id) currentAnchors.push(el.id);
    });
    currentHeight += nodeHeight;
  }

  if (currentNodes.length > 0) {
    slices.push({ html: currentNodes.join("\n"), anchors: currentAnchors, manualBreakBefore: nextSliceManualBreak });
  }
  if (slices.length === 0) {
    slices.push({ html: "", anchors: [] });
  }

  sandbox.remove();
  return slices;
}

export interface PaginateOptions {
  includeCover?: boolean;
  includeToc?: boolean;
}

export function paginateBook(
  bookId: string,
  config: BookConfig,
  chapters: ChapterData[],
  indexEntries: IndexEntry[],
  optionsOrFlag: boolean | PaginateOptions = true
): PaginatedBookResult {
  const opts: PaginateOptions =
    typeof optionsOrFlag === "boolean"
      ? { includeCover: optionsOrFlag, includeToc: optionsOrFlag }
      : optionsOrFlag;
  const includeCover = opts.includeCover ?? true;
  const includeToc = opts.includeToc ?? true;

  const pg: PageConfig = config.pageConfig || {
    pageSize: "A4",
    orientation: "portrait",
    marginTop: 12,
    marginBottom: 12,
    marginLeft: 12,
    marginRight: 12,
    fontSize: 13,
    lineHeight: 1.55,
  };
  const fontSizePx = pg.fontSize || 13;
  const lineHeight = pg.lineHeight || 1.55;

  const { widthMm, heightMm } = getEffectivePageDimsMm(pg);
  const hfReserveMm = config.headerFooter?.enabled ? 26 : 0;
  const safetyMm = 12;
  const contentWidthPx = Math.max(220, (widthMm - pg.marginLeft - pg.marginRight) * MM_TO_PX);
  const contentHeightPx = Math.max(200, (heightMm - pg.marginTop - pg.marginBottom - hfReserveMm - safetyMm) * MM_TO_PX);

  const rawPages: Array<Omit<PaginatedPage, "pageNumber" | "totalPages" | "headerHtml" | "footerHtml">> = [];
  const anchorPageMap = new Map<string, number>();

  // 1. Cover Page
  if (includeCover) {
    const coverHtml =
      `<div class="book-cover">` +
      `<h1>${escapeHtml(config.title || "Untitled Book")}</h1>` +
      (config.subtitle ? `<p class="book-subtitle">${escapeHtml(config.subtitle)}</p>` : "") +
      (config.author ? `<p class="book-author">By ${escapeHtml(config.author)}</p>` : "") +
      `</div>`;
    rawPages.push({
      kind: "cover",
      chapterTitle: "Cover",
      fileName: "",
      chapterIndex: 0,
      bodyHtml: coverHtml,
    });
  }

  // 2. Reserve TOC page count (first pass to know TOC pages, usually 1+)
  const hasToc = includeToc && config.indexConfig.enabled && indexEntries.length > 0;
  const buildTocHtml = (entries: IndexEntry[], withHeading: boolean) => {
    const items = entries
      .map(
        (e) =>
          `<li class="toc-item" style="margin-left:${e.depth * 18}px;font-weight:${e.kind === "chapter" ? 600 : 400}">` +
          `<a href="#${escapeHtml(e.anchor)}">` +
          (e.label ? `<span class="toc-lbl">${escapeHtml(e.label)}</span> ` : "") +
          `<span>${escapeHtml(e.text)}</span>` +
          `<span class="toc-dots"></span>` +
          (e.pageNumber !== undefined ? `<span class="toc-page-num">${e.pageNumber}</span>` : "") +
          `</a></li>`
      )
      .join("");
    return (withHeading ? `<h2>${escapeHtml(config.indexConfig.title || "Table of Contents")}</h2>` : "") + `<ul class="toc-list">${items}</ul>`;
  };

  let tocSlicesCount = 0;
  if (hasToc) {
    const roughTocSlices = measureBlockSlices(buildTocHtml(indexEntries, true), contentWidthPx, contentHeightPx, fontSizePx, lineHeight);
    tocSlicesCount = Math.max(1, roughTocSlices.length);
  }

  // Placeholder slots for TOC pages so chapter page numbers are exact
  const tocInsertIdx = rawPages.length;
  for (let t = 0; t < tocSlicesCount; t++) {
    rawPages.push({
      kind: "toc",
      chapterTitle: config.indexConfig.title || "Table of Contents",
      fileName: "",
      chapterIndex: 0,
      bodyHtml: "",
    });
  }

  // 3. Paginate each chapter into physical paper slices
  chapters.forEach((ch, chIdx) => {
    const chHtml = parseMarkdown(ch.content, {
      bookId,
      chapterIndex: chIdx,
      chapterRelPath: ch.relPath,
      codeConfig: config.codeConfig,
      editable: false,
    });
    const slices = measureBlockSlices(chHtml, contentWidthPx, contentHeightPx, fontSizePx, lineHeight);
    slices.forEach((slice, sIdx) => {
      const pageNum = rawPages.length + 1;
      if (sIdx === 0) {
        anchorPageMap.set(`chapter-${chIdx}`, pageNum);
      }
      for (const a of slice.anchors) {
        if (!anchorPageMap.has(a)) anchorPageMap.set(a, pageNum);
      }
      const manualBreakMarker = slice.manualBreakBefore ? '<div data-manual-break="true" style="display:none"></div>' : "";
      rawPages.push({
        kind: "chapter",
        chapterTitle: ch.title || ch.name,
        fileName: ch.name,
        chapterIndex: chIdx + 1,
        bodyHtml: manualBreakMarker + (sIdx === 0 ? `<div id="chapter-${chIdx}"></div>${slice.html}` : slice.html),
      });
    });
  });

  // 4. Populate TOC with exact physical page numbers
  const updatedIndex: IndexEntry[] = indexEntries.map((e) => ({
    ...e,
    pageNumber: anchorPageMap.get(e.anchor) ?? e.pageNumber,
  }));

  if (hasToc) {
    const perPage = Math.max(1, Math.ceil(updatedIndex.length / tocSlicesCount));
    for (let t = 0; t < tocSlicesCount; t++) {
      const chunk = updatedIndex.slice(t * perPage, (t + 1) * perPage);
      rawPages[tocInsertIdx + t].bodyHtml = buildTocHtml(chunk, t === 0);
    }
  }

  // 5. Evaluate Header & Footer with exact totalPages
  const totalPages = rawPages.length;
  const today = new Date().toISOString().slice(0, 10);
  const dividerCls = config.headerFooter?.showDivider ? "with-divider" : "";

  const pages: PaginatedPage[] = rawPages.map((rp, idx) => {
    const pageNumber = idx + 1;
    const ev = evaluateHeaderFooter(config.headerFooter, {
      book_title: config.title || "Untitled Book",
      author: config.author || "",
      chapter_title: rp.chapterTitle,
      file_name: rp.fileName,
      page: pageNumber,
      total_pages: totalPages,
      date: today,
      year: today.slice(0, 4),
      chapter_index: rp.chapterIndex,
      total_chapters: chapters.length,
    });

    const headerHtml =
      ev.hideHeader || (!ev.headerLeft && !ev.headerCenter && !ev.headerRight)
        ? ""
        : `<div class="book-hf-bar book-hf-header ${dividerCls}"><span>${escapeHtml(ev.headerLeft)}</span><span>${escapeHtml(ev.headerCenter)}</span><span>${escapeHtml(ev.headerRight)}</span></div>`;

    const footerHtml =
      ev.hideFooter || (!ev.footerLeft && !ev.footerCenter && !ev.footerRight)
        ? ""
        : `<div class="book-hf-bar book-hf-footer ${dividerCls}"><span>${escapeHtml(ev.footerLeft)}</span><span>${escapeHtml(ev.footerCenter)}</span><span>${escapeHtml(ev.footerRight)}</span></div>`;

    return {
      ...rp,
      pageNumber,
      totalPages,
      headerHtml,
      footerHtml,
    };
  });

  return { pages, updatedIndex, widthMm, heightMm, pageConfig: pg };
}
